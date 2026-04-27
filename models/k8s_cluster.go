package models

import (
	"time"

	"gorm.io/gorm"
)

// ClusterStatus represents the connection status of a K8s cluster
type ClusterStatus string

const (
	ClusterStatusPending ClusterStatus = "pending"
	ClusterStatusOnline ClusterStatus = "online"
	ClusterStatusOffline ClusterStatus = "offline"
)

// K8sCluster represents a Kubernetes cluster registered in the platform
type K8sCluster struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(100);not null;index" json:"name"`
	Labels      StringArray    `gorm:"type:json" json:"labels"`
	Server      string         `gorm:"type:varchar(255)" json:"server"` // Extracted from kubeconfig context
	Status      ClusterStatus  `gorm:"type:varchar(20);default:'pending'" json:"status"`
	Kubeconfig  string         `gorm:"type:text;not null" json:"-"` // ENCRYPTED, NEVER exposed (per SEC-01)
	CreatedBy   uint           `json:"createdBy"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the table name for K8sCluster
func (K8sCluster) TableName() string {
	return "k8s_clusters"
}

// K8sClusterResponse is the API response type (excludes Kubeconfig)
type K8sClusterResponse struct {
	ID        uint          `json:"id"`
	Name      string        `json:"name"`
	Labels    []string     `json:"labels"`
	Server    string        `json:"server"`
	Status    ClusterStatus `json:"status"`
	CreatedBy uint          `json:"createdBy"`
	CreatedAt time.Time     `json:"createdAt"`
	UpdatedAt time.Time     `json:"updatedAt"`
}

// ToResponse converts K8sCluster to K8sClusterResponse
func (c *K8sCluster) ToResponse() K8sClusterResponse {
	return K8sClusterResponse{
		ID:        c.ID,
		Name:      c.Name,
		Labels:    c.Labels,
		Server:    c.Server,
		Status:    c.Status,
		CreatedBy: c.CreatedBy,
		CreatedAt: c.CreatedAt,
		UpdatedAt: c.UpdatedAt,
	}
}

// ClusterRole represents a user's role for a specific cluster
type ClusterRole string

const (
	ClusterRoleViewer   ClusterRole = "viewer"
	ClusterRoleOperator ClusterRole = "operator"
	ClusterRoleAdmin   ClusterRole = "admin"
)

// ClusterUser represents a user's access permission to a cluster
type ClusterUser struct {
	ID        uint   `gorm:"primaryKey" json:"id"`
	UserID    uint   `gorm:"not null;index:idx_user_cluster,unique" json:"userId"`
	ClusterID uint   `gorm:"not null;index:idx_user_cluster,unique" json:"clusterId"`
	Role      ClusterRole `gorm:"type:varchar(20);not null;default:'viewer'" json:"role"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

func (ClusterUser) TableName() string {
	return "cluster_users"
}
