package cmdb

import "time"

// DiscoverySource defines a data source for auto-discovering CI instances
type DiscoverySource struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Name        string    `gorm:"size:128;not null" json:"name"`          // e.g. "prod-k8s", "prometheus-main"
	SourceType  string    `gorm:"size:32;not null;index" json:"sourceType"` // k8s / prometheus / ssh
	Config      JSONMap   `gorm:"type:json" json:"config"`                // connection config (k8s cluster ID, prom URL, etc.)
	TargetModel string    `gorm:"size:64" json:"targetModel"`             // server / pod / application
	IsEnabled   bool      `json:"isEnabled"`
	LastSyncAt  *time.Time `json:"lastSyncAt"`
	Creator     string    `gorm:"size:64" json:"creator"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

func (DiscoverySource) TableName() string { return "cmdb_discovery_sources" }

// DiscoveryHistory records a sync run
type DiscoveryHistory struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	SourceID      uint      `gorm:"index;not null" json:"sourceId"`
	Status        string    `gorm:"size:32;default:'running'" json:"status"` // running / success / failed
	ItemsFound    int       `json:"itemsFound"`
	ItemsCreated  int       `json:"itemsCreated"`
	ItemsUpdated  int       `json:"itemsUpdated"`
	ErrorMessage  string    `gorm:"type:text" json:"errorMessage"`
	StartedAt     time.Time `json:"startedAt"`
	FinishedAt    *time.Time `json:"finishedAt"`
	CreatedAt     time.Time `json:"createdAt"`
}

func (DiscoveryHistory) TableName() string { return "cmdb_discovery_history" }
