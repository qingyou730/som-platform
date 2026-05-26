package models

import (
	"time"
)

// ApprovalStatus represents the status of an approval record
type ApprovalStatus string

const (
	ApprovalStatusPending  ApprovalStatus = "pending"
	ApprovalStatusApproved ApprovalStatus = "approved"
	ApprovalStatusRejected ApprovalStatus = "rejected"
)

// Approval represents a workflow execution approval record
type Approval struct {
	ID             uint           `gorm:"primaryKey" json:"id"`
	ExecutionID    uint           `gorm:"uniqueIndex:idx_approval_exec_node;not null" json:"executionId"`
	NodeID         *uint          `json:"nodeId,omitempty"` // NULL = workflow-level approval, non-NULL = node-level approval within a run
	Execution      *WorkflowExecution `gorm:"foreignKey:ExecutionID" json:"execution,omitempty"`
	WorkflowID     uint           `gorm:"not null;index" json:"workflowId"`
	Workflow       *Workflow      `gorm:"foreignKey:WorkflowID" json:"workflow,omitempty"`
	Status         ApprovalStatus `gorm:"type:varchar(20);default:'pending'" json:"status"`
	RequesterID    uint           `gorm:"not null" json:"requesterId"`
	Requester      *User          `gorm:"foreignKey:RequesterID" json:"requester,omitempty"`
	ApproverID     *uint          `json:"approverId,omitempty"`
	Approver       *User          `gorm:"foreignKey:ApproverID" json:"approver,omitempty"`
	ApprovalReason string         `gorm:"type:text" json:"approvalReason,omitempty"`
	WechatMsgID    string         `gorm:"type:varchar(64)" json:"wechatMsgId,omitempty"`
	CreatedAt      time.Time      `json:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt"`
}

// TableName returns the table name for Approval
func (Approval) TableName() string {
	return "approvals"
}

// ApprovalResponse is the API response type for approval records
type ApprovalResponse struct {
	ID             uint           `json:"id"`
	ExecutionID    uint           `json:"executionId"`
	NodeID         *uint          `json:"nodeId,omitempty"`
	WorkflowID     uint           `json:"workflowId"`
	WorkflowName   string         `json:"workflowName,omitempty"`
	Status         ApprovalStatus `json:"status"`
	RequesterID    uint           `json:"requesterId"`
	RequesterName  string         `json:"requesterName,omitempty"`
	ApproverID     *uint          `json:"approverId,omitempty"`
	ApproverName   string         `json:"approverName,omitempty"`
	ApprovalReason string         `json:"approvalReason,omitempty"`
	CreatedAt      time.Time      `json:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt"`
}

// ToResponse converts Approval to ApprovalResponse
func (a *Approval) ToResponse() ApprovalResponse {
	resp := ApprovalResponse{
		ID:             a.ID,
		ExecutionID:    a.ExecutionID,
		NodeID:         a.NodeID,
		WorkflowID:     a.WorkflowID,
		Status:         a.Status,
		RequesterID:    a.RequesterID,
		ApproverID:     a.ApproverID,
		ApprovalReason: a.ApprovalReason,
		CreatedAt:      a.CreatedAt,
		UpdatedAt:      a.UpdatedAt,
	}
	if a.Workflow != nil {
		resp.WorkflowName = a.Workflow.Name
	}
	if a.Requester != nil {
		resp.RequesterName = a.Requester.Username
	}
	if a.Approver != nil {
		resp.ApproverName = a.Approver.Username
	}
	return resp
}
