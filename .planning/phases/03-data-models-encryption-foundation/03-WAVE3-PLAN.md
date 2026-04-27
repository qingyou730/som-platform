---
wave: 3
depends_on: [1, 2]
requirements: [CRED-01, CRED-02, CRED-03, CRED-04, HOST-01, HOST-02, HOST-03, HOST-04, SCRIPT-01, SCRIPT-02, SCRIPT-03]
files_modified: [services/credential_svc.go, services/host_svc.go, services/script_svc.go]
autonomous: true
---

# Wave 3: Service Layer

## Overview

Implement service layer for credentials, hosts, and scripts. Services handle:
- CRUD operations with GORM
- AES-256-GCM encryption/decryption for credentials
- SSH connection testing (single and batch)
- Script validation (interpreter whitelist, size limits)

## Decisions from Research

- **D-05:** Single host test: synchronous, 30s timeout
- **D-06:** Batch host test: async with configurable concurrency (default 5)
- **D-08:** Script size limit: 64KB enforced at service layer
- **D-09:** Interpreter whitelist: bash, sh, python3

---

## Task 1: Create Credential Service

### Action

Create `services/credential_svc.go`:

```go
package services

import (
    "errors"
    "som-platform/models"
    "som-platform/pkg/crypto"

    "gorm.io/gorm"
)

type CredentialService struct {
    db     *gorm.DB
    aesKey string // Hex-encoded 32-byte AES key
}

func NewCredentialService(db *gorm.DB, aesKey string) *CredentialService {
    return &CredentialService{db: db, aesKey: aesKey}
}

// CreatePasswordCredential creates a password-type credential with encrypted password
func (s *CredentialService) CreatePasswordCredential(name, username, password string) (*models.Credential, error) {
    encrypted, err := crypto.Encrypt([]byte(password), s.aesKey)
    if err != nil {
        return nil, errors.New("failed to encrypt password")
    }

    cred := &models.Credential{
        Name:     name,
        Type:     models.CredentialTypePassword,
        Username: username,
        Secret:   string(encrypted),
    }

    if err := s.db.Create(cred).Error; err != nil {
        return nil, err
    }
    return cred, nil
}

// CreatePrivateKeyCredential creates a private-key-type credential with encrypted private key
func (s *CredentialService) CreatePrivateKeyCredential(name, username, privateKey string) (*models.Credential, error) {
    encrypted, err := crypto.Encrypt([]byte(privateKey), s.aesKey)
    if err != nil {
        return nil, errors.New("failed to encrypt private key")
    }

    cred := &models.Credential{
        Name:     name,
        Type:     models.CredentialTypePrivateKey,
        Username: username,
        Secret:   string(encrypted),
    }

    if err := s.db.Create(cred).Error; err != nil {
        return nil, err
    }
    return cred, nil
}

// GetCredential retrieves a credential by ID (does NOT expose Secret)
func (s *CredentialService) GetCredential(id uint) (*models.Credential, error) {
    var cred models.Credential
    if err := s.db.First(&cred, id).Error; err != nil {
        return nil, err
    }
    return &cred, nil
}

// ListCredentials returns all credentials (paginated, no Secret)
func (s *CredentialService) ListCredentials(page, pageSize int) ([]models.Credential, int64, error) {
    var creds []models.Credential
    var total int64

    s.db.Model(&models.Credential{}).Count(&total)

    offset := (page - 1) * pageSize
    if err := s.db.Offset(offset).Limit(pageSize).Find(&creds).Error; err != nil {
        return nil, 0, err
    }
    return creds, total, nil
}

// UpdateCredentialFields updates non-secret fields (name, username)
func (s *CredentialService) UpdateCredentialFields(id uint, updates map[string]interface{}) error {
    return s.db.Model(&models.Credential{}).Where("id = ?", id).Updates(updates).Error
}

// UpdateCredentialPassword updates the password for a password-type credential
func (s *CredentialService) UpdateCredentialPassword(id uint, newPassword string) error {
    encrypted, err := crypto.Encrypt([]byte(newPassword), s.aesKey)
    if err != nil {
        return errors.New("failed to encrypt password")
    }

    return s.db.Model(&models.Credential{}).Where("id = ? AND type = ?", id, models.CredentialTypePassword).
        Update("secret", string(encrypted)).Error
}

// UpdateCredentialPrivateKey updates the private key for a private-key-type credential
func (s *CredentialService) UpdateCredentialPrivateKey(id uint, newPrivateKey string) error {
    encrypted, err := crypto.Encrypt([]byte(newPrivateKey), s.aesKey)
    if err != nil {
        return errors.New("failed to encrypt private key")
    }

    return s.db.Model(&models.Credential{}).Where("id = ? AND type = ?", id, models.CredentialTypePrivateKey).
        Update("secret", string(encrypted)).Error
}

// DeleteCredential soft-deletes a credential
func (s *CredentialService) DeleteCredential(id uint) error {
    return s.db.Delete(&models.Credential{}, id).Error
}

// DecryptSecret decrypts the credential secret and returns plaintext
func (s *CredentialService) DecryptSecret(cred *models.Credential) (string, error) {
    decrypted, err := crypto.Decrypt([]byte(cred.Secret), s.aesKey)
    if err != nil {
        return "", errors.New("failed to decrypt credential")
    }
    return string(decrypted), nil
}

// AssociateHostWithCredential associates a credential with a host
func (s *CredentialService) AssociateHostWithCredential(hostID, credID uint, priority int) error {
    hc := models.HostCredential{
        HostID:       hostID,
        CredentialID: credID,
        Priority:     priority,
    }
    return s.db.Create(&hc).Error
}

// DisassociateHostFromCredential removes a credential association from a host
func (s *CredentialService) DisassociateHostFromCredential(hostID, credID uint) error {
    return s.db.Delete(&models.HostCredential{}, "host_id = ? AND credential_id = ?", hostID, credID).Error
}

// ListCredentialsByHost returns all credentials associated with a host (ordered by priority)
func (s *CredentialService) ListCredentialsByHost(hostID uint) ([]models.Credential, error) {
    var creds []models.Credential
    err := s.db.Raw(`
        SELECT c.* FROM credentials c
        INNER JOIN host_credentials hc ON c.id = hc.credential_id
        WHERE hc.host_id = ?
        ORDER BY hc.priority ASC`, hostID).Scan(&creds).Error
    return creds, err
}
```

### read_first

- `services/asset_service.go` — Existing service pattern reference
- `pkg/crypto/aes.go` — Encryption functions
- `models/credential.go` — Credential model
- `03-RESEARCH.md` — Encryption service layer design (Section 5)

### acceptance_criteria

- [ ] `grep -n "func NewCredentialService" services/credential_svc.go` confirms constructor
- [ ] `grep -n "func.*CreatePasswordCredential" services/credential_svc.go` confirms creation method
- [ ] `grep -n "func.*CreatePrivateKeyCredential" services/credential_svc.go` confirms creation method
- [ ] `grep -n "func.*DecryptSecret" services/credential_svc.go` confirms decryption method
- [ ] `grep -n "func.*UpdateCredentialFields" services/credential_svc.go` confirms field update method
- [ ] `grep -n "crypto.Encrypt" services/credential_svc.go` confirms encryption usage
- [ ] `grep -n "crypto.Decrypt" services/credential_svc.go` confirms decryption usage
- [ ] `grep -n "AssociateHostWithCredential" services/credential_svc.go` confirms host association
- [ ] `grep -n "gorm.DeletedAt" services/credential_svc.go` confirms soft delete

---

## Task 2: Create Host Service

### Action

Create `services/host_svc.go`:

```go
package services

import (
    "context"
    "errors"
    "fmt"
    "som-platform/models"
    "som-platform/pkg/crypto"
    "sync"
    "time"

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
    credService    *CredentialService
    maxConcurrency int
}

// NewHostService creates a new HostService
func NewHostService(db *gorm.DB, credService *CredentialService, maxConcurrency int) *HostService {
    return &HostService{
        db:             db,
        credService:    credService,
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
func (s *HostService) ListHosts(page, pageSize int, tags []string) ([]models.Host, int64, error) {
    var hosts []models.Host
    var total int64

    query := s.db.Model(&models.Host{})
    if len(tags) > 0 {
        // Filter by tags (JSON array containment)
        for _, tag := range tags {
            query = query.Where("JSON_CONTAINS(tags, ?)", fmt.Sprintf(`"%s"`, tag))
        }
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
```

### read_first

- `services/asset_service.go` — Service pattern reference
- `models/host.go` — Host model
- `03-RESEARCH.md` — SSH connection testing (Section 3)
- `03-CONTEXT.md` — D-05, D-06 decisions

### acceptance_criteria

- [ ] `grep -n "func NewHostService" services/host_svc.go` confirms constructor
- [ ] `grep -n "func.*TestHostConnection" services/host_svc.go` confirms test method
- [ ] `grep -n "func.*BatchTestHosts" services/host_svc.go` confirms batch test method
- [ ] `grep -n "ssh.ClientConfig" services/host_svc.go` confirms SSH config
- [ ] `grep -n "ssh.Dial" services/host_svc.go` confirms SSH dial
- [ ] `grep -n "maxConcurrency" services/host_svc.go` confirms concurrency control
- [ ] `grep -n "sync.WaitGroup" services/host_svc.go` confirms waitgroup usage
- [ ] `grep -n "ssh.InsecureIgnoreHostKey" services/host_svc.go` confirms host key callback

---

## Task 3: Create Script Service

### Action

Create `services/script_svc.go`:

```go
package services

import (
    "errors"
    "som-platform/models"

    "gorm.io/gorm"
)

type ScriptService struct {
    db *gorm.DB
}

func NewScriptService(db *gorm.DB) *ScriptService {
    return &ScriptService{db: db}
}

// CreateScript creates a new script with validation
func (s *ScriptService) CreateScript(name, description, interpreter, content string) (*models.Script, error) {
    // Validate interpreter whitelist
    if !models.ValidateInterpreter(interpreter) {
        return nil, errors.New("invalid interpreter: must be one of bash, sh, python3")
    }

    // Validate and set size
    size := int64(len(content))
    if size > models.MaxScriptSize {
        return nil, errors.New("script size exceeds 64KB limit")
    }

    if size == 0 {
        return nil, errors.New("script content cannot be empty")
    }

    script := &models.Script{
        Name:        name,
        Description: description,
        Interpreter: interpreter,
        Content:     content,
        Size:        size,
    }

    if err := s.db.Create(script).Error; err != nil {
        return nil, err
    }
    return script, nil
}

// GetScript retrieves a script by ID (includes Content)
func (s *ScriptService) GetScript(id uint) (*models.Script, error) {
    var script models.Script
    if err := s.db.First(&script, id).Error; err != nil {
        return nil, err
    }
    return &script, nil
}

// ListScripts returns all scripts (paginated)
func (s *ScriptService) ListScripts(page, pageSize int, interpreter string) ([]models.Script, int64, error) {
    var scripts []models.Script
    var total int64

    query := s.db.Model(&models.Script{})
    if interpreter != "" {
        query = query.Where("interpreter = ?", interpreter)
    }

    query.Count(&total)

    offset := (page - 1) * pageSize
    if err := query.Offset(offset).Limit(pageSize).Find(&scripts).Error; err != nil {
        return nil, 0, err
    }
    return scripts, total, nil
}

// UpdateScript updates script fields (with validation)
func (s *ScriptService) UpdateScript(id uint, updates map[string]interface{}) error {
    // If interpreter is being changed, validate it
    if interp, ok := updates["interpreter"].(string); ok {
        if !models.ValidateInterpreter(interp) {
            return errors.New("invalid interpreter: must be one of bash, sh, python3")
        }
    }

    // If content is being changed, validate size
    if content, ok := updates["content"].(string); ok {
        size := int64(len(content))
        if size > models.MaxScriptSize {
            return errors.New("script size exceeds 64KB limit")
        }
        updates["size"] = size
    }

    return s.db.Model(&models.Script{}).Where("id = ?", id).Updates(updates).Error
}

// DeleteScript soft-deletes a script
func (s *ScriptService) DeleteScript(id uint) error {
    return s.db.Delete(&models.Script{}, id).Error
}
```

### read_first

- `services/asset_service.go` — Service pattern reference
- `models/script.go` — Script model and validation functions
- `03-RESEARCH.md` — Script storage (Section 4)
- `03-CONTEXT.md` — D-07, D-08, D-09 decisions

### acceptance_criteria

- [ ] `grep -n "func NewScriptService" services/script_svc.go` confirms constructor
- [ ] `grep -n "func.*CreateScript" services/script_svc.go` confirms create method
- [ ] `grep -n "ValidateInterpreter" services/script_svc.go` confirms interpreter validation
- [ ] `grep -n "MaxScriptSize" services/script_svc.go` confirms size limit check
- [ ] `grep -n "script size exceeds" services/script_svc.go` confirms error message
- [ ] `grep -n "gorm.DeletedAt" services/script_svc.go` confirms soft delete

---

## Wave 3 Deliverables

| File | Status |
|------|--------|
| `services/credential_svc.go` | Created with CRUD + encryption |
| `services/host_svc.go` | Created with CRUD + SSH testing |
| `services/script_svc.go` | Created with CRUD + validation |

---

## Notes

- CredentialService holds the AES key and handles encryption/decryption
- HostService depends on CredentialService for SSH authentication
- Script validation happens at service layer, not just model layer
- BatchTestHosts uses semaphore pattern for concurrency control
- SSH uses InsecureIgnoreHostKey() for testing (production may need proper host key management)

---

*Wave 3 plan created: 2026-04-22*
