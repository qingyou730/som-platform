package models

import (
	"time"

	"gorm.io/gorm"
)

// WorkflowStatus represents the status of a workflow
type WorkflowStatus string

const (
	WorkflowStatusDraft     WorkflowStatus = "draft"
	WorkflowStatusRunning  WorkflowStatus = "running"
	WorkflowStatusCompleted WorkflowStatus = "completed"
	WorkflowStatusFailed   WorkflowStatus = "failed"
)

// Workflow represents a saved workflow configuration
type Workflow struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(255);uniqueIndex;not null" json:"name"`
	Description string         `gorm:"type:text" json:"description"`
	Status           WorkflowStatus `gorm:"type:varchar(20);default:'draft'" json:"status"`
	RequiresApproval bool           `gorm:"default:false" json:"requiresApproval"`
	CreatedAt        time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
	// Relations with cascade delete
	Nodes []WorkflowNode `gorm:"foreignKey:WorkflowID;constraint:OnDelete:CASCADE" json:"nodes,omitempty"`
	Edges []WorkflowEdge `gorm:"foreignKey:WorkflowID;constraint:OnDelete:CASCADE" json:"edges,omitempty"`
}

// TableName returns the table name for Workflow
func (Workflow) TableName() string {
	return "workflows"
}

// WorkflowNode represents a node in the workflow canvas
type WorkflowNode struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	WorkflowID uint      `gorm:"not null;index" json:"workflowId"`
	NodeType   string    `gorm:"type:varchar(50);not null" json:"nodeType"` // shellScript
	Data       string    `gorm:"type:json;not null" json:"data"`            // JSON storing node config
	PositionX  float64   `gorm:"type:double" json:"positionX"`
	PositionY  float64   `gorm:"type:double" json:"positionY"`
	OrderIndex int       `gorm:"default:0" json:"orderIndex"`
	CreatedAt  time.Time `json:"createdAt"`
	UpdatedAt  time.Time `json:"updatedAt"`
}

// TableName returns the table name for WorkflowNode
func (WorkflowNode) TableName() string {
	return "workflow_nodes"
}

// WorkflowEdge represents a connection between two nodes
type WorkflowEdge struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	WorkflowID   uint      `gorm:"not null;index" json:"workflowId"`
	SourceNodeID uint      `gorm:"not null" json:"sourceNodeId"`
	TargetNodeID uint      `gorm:"not null" json:"targetNodeId"`
	EdgeType     string    `gorm:"type:varchar(50);default:'smoothstep'" json:"edgeType"`
	Animated     bool      `gorm:"default:true" json:"animated"`
	SourceHandle  string    `gorm:"type:varchar(50);default:''" json:"sourceHandle"`
	TargetHandle string    `gorm:"type:varchar(50);default:''" json:"targetHandle"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// TableName returns the table name for WorkflowEdge
func (WorkflowEdge) TableName() string {
	return "workflow_edges"
}
