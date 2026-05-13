package services

import (
	"encoding/base64"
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
		Secret:   base64.StdEncoding.EncodeToString(encrypted),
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
		Secret:   base64.StdEncoding.EncodeToString(encrypted),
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
func (s *CredentialService) ListCredentials(page, pageSize int, name string) ([]models.Credential, int64, error) {
	var creds []models.Credential
	var total int64

	query := s.db.Model(&models.Credential{})
	if name != "" {
		query = query.Where("name LIKE ?", "%"+name+"%")
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	if err := query.Offset(offset).Limit(pageSize).Find(&creds).Error; err != nil {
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
		Update("secret", base64.StdEncoding.EncodeToString(encrypted)).Error
}

// UpdateCredentialPrivateKey updates the private key for a private-key-type credential
func (s *CredentialService) UpdateCredentialPrivateKey(id uint, newPrivateKey string) error {
	encrypted, err := crypto.Encrypt([]byte(newPrivateKey), s.aesKey)
	if err != nil {
		return errors.New("failed to encrypt private key")
	}

	return s.db.Model(&models.Credential{}).Where("id = ? AND type = ?", id, models.CredentialTypePrivateKey).
		Update("secret", base64.StdEncoding.EncodeToString(encrypted)).Error
}

// DeleteCredential soft-deletes a credential
func (s *CredentialService) DeleteCredential(id uint) error {
	return s.db.Delete(&models.Credential{}, id).Error
}

// DecryptSecret decrypts the credential secret and returns plaintext
func (s *CredentialService) DecryptSecret(cred *models.Credential) (string, error) {
	secretBytes, err := base64.StdEncoding.DecodeString(cred.Secret)
	if err != nil {
		return "", errors.New("failed to decode secret: " + err.Error())
	}
	decrypted, err := crypto.Decrypt(secretBytes, s.aesKey)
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
