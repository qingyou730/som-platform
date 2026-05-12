package models

import (
	"time"

	"gorm.io/gorm"
)

// PrometheusConfig represents a Prometheus server configuration stored in database
type PrometheusConfig struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(100);not null" json:"name"`
	Environment string         `gorm:"type:varchar(20);not null;uniqueIndex" json:"environment"` // dev/staging/prod
	ClusterID   uint           `gorm:"not null;default:1" json:"clusterId"`                     // K8s cluster that hosts this Prometheus
	URL         string         `gorm:"type:varchar(500);not null" json:"url"`
	GrafanaURL  string         `gorm:"type:varchar(500)" json:"grafanaUrl"`
	Description string         `gorm:"type:text" json:"description"`
	Labels      StringArray    `gorm:"type:json" json:"labels"`
	IsDefault   bool           `gorm:"default:false" json:"isDefault"`
	CreatedBy   uint           `gorm:"not null" json:"createdBy"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the table name for PrometheusConfig
func (PrometheusConfig) TableName() string {
	return "prometheus_configs"
}

// PrometheusConfigResponse is the API response type (excludes sensitive fields)
type PrometheusConfigResponse struct {
	ID          uint      `json:"id"`
	Name        string    `json:"name"`
	Environment string    `json:"environment"`
	ClusterID   uint      `json:"clusterId"`
	URL         string    `json:"url"`
	GrafanaURL  string    `json:"grafanaUrl"`
	Description string    `json:"description"`
	Labels      []string  `json:"labels"`
	IsDefault   bool      `json:"isDefault"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// ToResponse converts PrometheusConfig to PrometheusConfigResponse
func (p *PrometheusConfig) ToResponse() PrometheusConfigResponse {
	labels := p.Labels
	if labels == nil {
		labels = []string{}
	}
	return PrometheusConfigResponse{
		ID:          p.ID,
		Name:        p.Name,
		Environment: p.Environment,
		ClusterID:   p.ClusterID,
		URL:         p.URL,
		GrafanaURL:  p.GrafanaURL,
		Description: p.Description,
		Labels:      labels,
		IsDefault:   p.IsDefault,
		CreatedAt:   p.CreatedAt,
		UpdatedAt:   p.UpdatedAt,
	}
}
