package models

import (
	"time"
)

// WorkflowNodeExecutionStatus represents the status of a workflow node execution
type WorkflowNodeExecutionStatus string

const (
	WorkflowNodeExecutionStatusPending WorkflowNodeExecutionStatus = "pending"
	WorkflowNodeExecutionStatusRunning WorkflowNodeExecutionStatus = "running"
	WorkflowNodeExecutionStatusSuccess WorkflowNodeExecutionStatus = "success"
	WorkflowNodeExecutionStatusFailed  WorkflowNodeExecutionStatus = "failed"
)

// WorkflowNodeExecution represents the execution status of a single node within a workflow execution
type WorkflowNodeExecution struct {
	ID           uint                         `gorm:"primaryKey" json:"id"`
	ExecutionID  uint                         `gorm:"not null;index" json:"executionId"`
	NodeID       uint                         `gorm:"not null" json:"nodeId"`
	NodeName     string                       `gorm:"type:varchar(255)" json:"nodeName"`
	Status       WorkflowNodeExecutionStatus `gorm:"type:varchar(20);default:'pending'" json:"status"`
	StartedAt    *time.Time                   `json:"startedAt,omitempty"`
	CompletedAt  *time.Time                   `json:"completedAt,omitempty"`
	ExitCode     *int                         `json:"exitCode,omitempty"`
	ErrorMessage string                       `gorm:"type:text" json:"errorMessage,omitempty"`
	CreatedAt    time.Time                    `json:"createdAt"`
	UpdatedAt    time.Time                    `json:"updatedAt"`
	// Relations
	Execution *WorkflowExecution `gorm:"foreignKey:ExecutionID" json:"execution,omitempty"`
	Node      *WorkflowNode     `gorm:"foreignKey:NodeID" json:"node,omitempty"`
}

func (WorkflowNodeExecution) TableName() string {
	return "workflow_node_executions"
}

// WorkflowNodeExecutionResponse is the API response type
type WorkflowNodeExecutionResponse struct {
	ID           uint                         `json:"id"`
	ExecutionID  uint                         `json:"executionId"`
	NodeID       uint                         `json:"nodeId"`
	NodeName     string                       `json:"nodeName"`
	Status       WorkflowNodeExecutionStatus `json:"status"`
	StartedAt    *time.Time                   `json:"startedAt,omitempty"`
	CompletedAt  *time.Time                   `json:"completedAt,omitempty"`
	ExitCode     *int                         `json:"exitCode,omitempty"`
	ErrorMessage string                       `json:"errorMessage,omitempty"`
	CreatedAt    time.Time                    `json:"createdAt"`
}

// ToResponse converts WorkflowNodeExecution to WorkflowNodeExecutionResponse
func (e *WorkflowNodeExecution) ToResponse() WorkflowNodeExecutionResponse {
	return WorkflowNodeExecutionResponse{
		ID:           e.ID,
		ExecutionID:  e.ExecutionID,
		NodeID:       e.NodeID,
		NodeName:     e.NodeName,
		Status:       e.Status,
		StartedAt:    e.StartedAt,
		CompletedAt:  e.CompletedAt,
		ExitCode:     e.ExitCode,
		ErrorMessage: e.ErrorMessage,
		CreatedAt:    e.CreatedAt,
	}
}
