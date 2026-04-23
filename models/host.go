package models

import (
	"time"

	"gorm.io/gorm"
)

// Host represents an SSH-accessible host
type Host struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	Name            string         `gorm:"type:varchar(100);not null" json:"name"`
	Hostname        string         `gorm:"type:varchar(255);not null;index" json:"hostname"`
	Port            int            `gorm:"default:22" json:"port"`
	Tags            StringArray    `gorm:"type:json" json:"tags"`
	DefaultCredID   *uint          `json:"defaultCredId"`
	DefaultCredential *Credential  `gorm:"foreignKey:DefaultCredID" json:"defaultCredential,omitempty"`
	Credentials     []Credential   `gorm:"many2many:host_credentials;JoinForeignKey:HostID;JoinReferences:CredentialID" json:"credentials,omitempty"`
	CreatedAt       time.Time      `json:"createdAt"`
	UpdatedAt       time.Time      `json:"updatedAt"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Host) TableName() string {
	return "hosts"
}

// HostResponse is the API response type
type HostResponse struct {
	ID            uint      `json:"id"`
	Name          string    `json:"name"`
	Hostname      string    `json:"hostname"`
	Port          int       `json:"port"`
	Tags          []string  `json:"tags"`
	DefaultCredID *uint     `json:"defaultCredId"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

// ToResponse converts Host to HostResponse
func (h *Host) ToResponse() HostResponse {
	return HostResponse{
		ID:            h.ID,
		Name:          h.Name,
		Hostname:      h.Hostname,
		Port:          h.Port,
		Tags:          h.Tags,
		DefaultCredID: h.DefaultCredID,
		CreatedAt:    h.CreatedAt,
		UpdatedAt:    h.UpdatedAt,
	}
}
