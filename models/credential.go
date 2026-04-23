package models

import (
	"time"

	"gorm.io/gorm"
)

// CredentialType represents the type of SSH credential
type CredentialType string

const (
	CredentialTypePassword   CredentialType = "password"
	CredentialTypePrivateKey CredentialType = "private_key"
)

// Credential represents an SSH credential (password or private key)
type Credential struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Name      string         `gorm:"type:varchar(100);not null;index" json:"name"`
	Type      CredentialType `gorm:"type:enum('password','private_key');not null" json:"type"`
	Username  string         `gorm:"type:varchar(100);not null" json:"username"`
	Secret    string         `gorm:"type:text;not null" json:"-"` // Encrypted storage, NEVER exposed via JSON
	Hosts     []Host         `gorm:"many2many:host_credentials" json:"hosts,omitempty"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Credential) TableName() string {
	return "credentials"
}

// HostCredential is the join table for Host-Credential many-to-many relationship
type HostCredential struct {
	HostID       uint `gorm:"primaryKey"`
	CredentialID uint `gorm:"primaryKey"`
	Priority     int  `gorm:"default:0"` // Lower number = higher priority
}

func (HostCredential) TableName() string {
	return "host_credentials"
}

// CredentialResponse is the API response type (excludes Secret)
type CredentialResponse struct {
	ID        uint           `json:"id"`
	Name      string         `json:"name"`
	Type      CredentialType `json:"type"`
	Username  string         `json:"username"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
}

// ToResponse converts Credential to CredentialResponse
func (c *Credential) ToResponse() CredentialResponse {
	return CredentialResponse{
		ID:        c.ID,
		Name:      c.Name,
		Type:      c.Type,
		Username:  c.Username,
		CreatedAt: c.CreatedAt,
		UpdatedAt: c.UpdatedAt,
	}
}
