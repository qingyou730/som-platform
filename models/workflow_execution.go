package models

import (
	"time"
)

// WorkflowExecutionStatus represents the status of a workflow execution
type WorkflowExecutionStatus string

const (
	WorkflowExecutionStatusPending   WorkflowExecutionStatus = "pending"
	WorkflowExecutionStatusRunning   WorkflowExecutionStatus = "running"
	WorkflowExecutionStatusCompleted WorkflowExecutionStatus = "completed"
	WorkflowExecutionStatusFailed    WorkflowExecutionStatus = "failed"
)

// WorkflowExecution represents a single execution run of a workflow
type WorkflowExecution struct {
	ID            uint                      `gorm:"primaryKey" json:"id"`
	WorkflowID   uint                      `gorm:"not null;index" json:"workflowId"`
	Status        WorkflowExecutionStatus   `gorm:"type:varchar(20);default:'pending'" json:"status"`
	ExecType      string                    `gorm:"column:exec_type;type:varchar(20);default:'single_node';index" json:"execType"`
	CurrentNodeID *uint                     `json:"currentNodeId,omitempty"`
	StartedAt     *time.Time                `json:"startedAt,omitempty"`
	CompletedAt   *time.Time                `json:"completedAt,omitempty"`
	Result        string                    `gorm:"type:text" json:"result,omitempty"`
	CreatedBy     uint                      `gorm:"not null" json:"createdBy"`
	CreatedAt     time.Time                 `json:"createdAt"`
	UpdatedAt     time.Time                 `json:"updatedAt"`
	// Relations
	Workflow *Workflow                 `gorm:"foreignKey:WorkflowID" json:"workflow,omitempty"`
	Logs     []WorkflowExecutionLog     `gorm:"foreignKey:ExecutionID;constraint:OnDelete:CASCADE" json:"logs,omitempty"`
}

func (WorkflowExecution) TableName() string {
	return "workflow_executions"
}

// WorkflowExecutionLog represents a log entry for a workflow node execution
type WorkflowExecutionLog struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	ExecutionID uint      `gorm:"not null;index" json:"executionId"`
	NodeID      uint      `gorm:"not null" json:"nodeId"`
	NodeName    string    `gorm:"type:varchar(255)" json:"nodeName"`
	LogContent  string    `gorm:"type:text" json:"logContent"`
	LogType     string    `gorm:"type:varchar(20)" json:"logType"` // stdout, stderr, info, error
	ExitCode    *int      `json:"exitCode,omitempty"`
	Timestamp   time.Time `json:"timestamp"`
}

func (WorkflowExecutionLog) TableName() string {
	return "workflow_execution_logs"
}

// WorkflowExecutionResponse is the API response type
type WorkflowExecutionResponse struct {
	ID            uint                    `json:"id"`
	ExecutionID   uint                    `json:"executionId"`
	WorkflowID    uint                    `json:"workflowId"`
	WorkflowName  string                 `json:"workflowName,omitempty"`
	Status        WorkflowExecutionStatus `json:"status"`
	ExecType      string                  `json:"execType"`
	CurrentNodeID *uint                   `json:"currentNodeId,omitempty"`
	StartedAt     *time.Time              `json:"startedAt,omitempty"`
	CompletedAt   *time.Time              `json:"completedAt,omitempty"`
	Result        string                  `json:"result,omitempty"`
	CreatedBy     uint                    `json:"createdBy"`
	CreatedAt     time.Time               `json:"createdAt"`
}

// ToResponse converts WorkflowExecution to WorkflowExecutionResponse
func (e *WorkflowExecution) ToResponse() WorkflowExecutionResponse {
	resp := WorkflowExecutionResponse{
		ID:            e.ID,
		ExecutionID:   e.ID,
		WorkflowID:    e.WorkflowID,
		Status:        e.Status,
		ExecType:      e.ExecType,
		CurrentNodeID: e.CurrentNodeID,
		StartedAt:     e.StartedAt,
		CompletedAt:   e.CompletedAt,
		Result:        e.Result,
		CreatedBy:     e.CreatedBy,
		CreatedAt:     e.CreatedAt,
	}
	if e.Workflow != nil {
		resp.WorkflowName = e.Workflow.Name
	}
	return resp
}
