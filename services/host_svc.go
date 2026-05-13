package services

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"som-platform/models"

	"golang.org/x/crypto/ssh"
	"gorm.io/gorm"
)

const defaultSSHTimeout = 30 * time.Second

// SSHTestResult represents the result of an SSH connection test
type SSHTestResult struct {
	HostID  uint
	Success bool
	Error   string
}

// SSHAuthMethod interface for SSH authentication
type SSHAuthMethod interface {
	Auth() []ssh.AuthMethod
}

// PasswordAuth implements SSHAuthMethod for password authentication
type PasswordAuth struct {
	Password string
}

func (p PasswordAuth) Auth() []ssh.AuthMethod {
	return []ssh.AuthMethod{ssh.Password(p.Password)}
}

// PrivateKeyAuth implements SSHAuthMethod for private key authentication
type PrivateKeyAuth struct {
	PrivateKey string
}

func (p PrivateKeyAuth) Auth() []ssh.AuthMethod {
	signer, err := ssh.ParsePrivateKey([]byte(p.PrivateKey))
	if err != nil {
		return []ssh.AuthMethod{}
	}
	return []ssh.AuthMethod{ssh.PublicKeys(signer)}
}

type HostService struct {
	db             *gorm.DB
	credService   *CredentialService
	maxConcurrency int
}

// NewHostService creates a new HostService
func NewHostService(db *gorm.DB, credService *CredentialService, maxConcurrency int) *HostService {
	return &HostService{
		db:             db,
		credService:   credService,
		maxConcurrency: maxConcurrency,
	}
}

// CreateHost creates a new host
func (s *HostService) CreateHost(name, hostname string, port int, tags []string, defaultCredID *uint) (*models.Host, error) {
	host := &models.Host{
		Name:          name,
		Hostname:      hostname,
		Port:          port,
		Tags:          tags,
		DefaultCredID: defaultCredID,
	}

	if err := s.db.Create(host).Error; err != nil {
		return nil, err
	}
	return host, nil
}

// GetHost retrieves a host by ID with credentials preloaded
func (s *HostService) GetHost(id uint) (*models.Host, error) {
	var host models.Host
	if err := s.db.Preload("Credentials").Preload("DefaultCredential").First(&host, id).Error; err != nil {
		return nil, err
	}
	return &host, nil
}

// ListHosts returns all hosts (paginated)
func (s *HostService) ListHosts(page, pageSize int, tags []string, name string) ([]models.Host, int64, error) {
	var hosts []models.Host
	var total int64

	query := s.db.Model(&models.Host{})
	if len(tags) > 0 {
		// Filter by tags (JSON array containment)
		for _, tag := range tags {
			query = query.Where("JSON_CONTAINS(tags, ?)", fmt.Sprintf(`"%s"`, tag))
		}
	}
	if name != "" {
		query = query.Where("name LIKE ? OR hostname LIKE ?", "%"+name+"%", "%"+name+"%")
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).Find(&hosts).Error; err != nil {
		return nil, 0, err
	}
	return hosts, total, nil
}

// UpdateHost updates host fields
func (s *HostService) UpdateHost(id uint, updates map[string]interface{}) error {
	return s.db.Model(&models.Host{}).Where("id = ?", id).Updates(updates).Error
}

// DeleteHost soft-deletes a host
func (s *HostService) DeleteHost(id uint) error {
	return s.db.Delete(&models.Host{}, id).Error
}

// TestHostConnection tests SSH connection to a single host using its default credential
func (s *HostService) TestHostConnection(hostID uint) (*SSHTestResult, error) {
	host, err := s.GetHost(hostID)
	if err != nil {
		return &SSHTestResult{HostID: hostID, Success: false, Error: "host not found"}, nil
	}

	if host.DefaultCredID == nil {
		return &SSHTestResult{HostID: hostID, Success: false, Error: "no default credential set"}, nil
	}

	cred, err := s.credService.GetCredential(*host.DefaultCredID)
	if err != nil {
		return &SSHTestResult{HostID: hostID, Success: false, Error: "credential not found"}, nil
	}

	return s.testSSHWithCredential(host, cred)
}

// testSSHWithCredential performs SSH connection test with a specific credential
func (s *HostService) testSSHWithCredential(host *models.Host, cred *models.Credential) (*SSHTestResult, error) {
	password, err := s.credService.DecryptSecret(cred)
	if err != nil {
		return &SSHTestResult{HostID: host.ID, Success: false, Error: "failed to decrypt credential"}, nil
	}

	var auth SSHAuthMethod
	switch cred.Type {
	case models.CredentialTypePassword:
		auth = PasswordAuth{Password: password}
	case models.CredentialTypePrivateKey:
		auth = PrivateKeyAuth{PrivateKey: password}
	default:
		return &SSHTestResult{HostID: host.ID, Success: false, Error: "unknown credential type"}, nil
	}

	success, err := testSSHConnection(host.Hostname, host.Port, cred.Username, auth, defaultSSHTimeout)
	if err != nil {
		return &SSHTestResult{HostID: host.ID, Success: false, Error: err.Error()}, nil
	}

	return &SSHTestResult{HostID: host.ID, Success: success, Error: ""}, nil
}

// testSSHConnection establishes an SSH connection to test connectivity
func testSSHConnection(hostname string, port int, username string, auth SSHAuthMethod, timeout time.Duration) (bool, error) {
	config := &ssh.ClientConfig{
		User:            username,
		Auth:            auth.Auth(),
		HostKeyCallback: ssh.InsecureIgnoreHostKey(),
		Timeout:         timeout,
	}

	addr := fmt.Sprintf("%s:%d", hostname, port)
	client, err := ssh.Dial("tcp", addr, config)
	if err != nil {
		return false, errors.New("connection failed: " + err.Error())
	}
	defer client.Close()

	session, err := client.NewSession()
	if err != nil {
		return false, errors.New("session creation failed: " + err.Error())
	}
	defer session.Close()

	return true, nil
}

// BatchTestHosts tests SSH connectivity for multiple hosts concurrently
func (s *HostService) BatchTestHosts(hostIDs []uint) []SSHTestResult {
	results := make([]SSHTestResult, 0, len(hostIDs))
	var mu sync.Mutex
	semaphore := make(chan struct{}, s.maxConcurrency)
	var wg sync.WaitGroup

	for _, hostID := range hostIDs {
		wg.Add(1)
		go func(id uint) {
			defer wg.Done()
			semaphore <- struct{}{}        // acquire
			defer func() { <-semaphore }() // release

			result, _ := s.TestHostConnection(id)
			mu.Lock()
			results = append(results, *result)
			mu.Unlock()
		}(hostID)
	}

	wg.Wait()
	return results
}
