package services

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"som-platform/models"

	"gorm.io/gorm"
)

// ApprovalService handles approval business logic
type ApprovalService struct {
	db             *gorm.DB
	wecomWebhookURL string
	platformURL     string
}

// NewApprovalService creates a new ApprovalService
func NewApprovalService(db *gorm.DB, wecomWebhookURL, platformURL string) *ApprovalService {
	return &ApprovalService{
		db:             db,
		wecomWebhookURL: wecomWebhookURL,
		platformURL:     platformURL,
	}
}

// SendApprovalRequest sends an approval request notification to WeChat Work
func (s *ApprovalService) SendApprovalRequest(approval *models.Approval) error {
	if s.wecomWebhookURL == "" {
		return nil // No webhook configured, skip notification
	}

	// Load execution and workflow info
	var execution models.WorkflowExecution
	if err := s.db.Preload("Workflow").First(&execution, approval.ExecutionID).Error; err != nil {
		return fmt.Errorf("failed to load execution: %w", err)
	}

	var requester models.User
	if err := s.db.First(&requester, approval.RequesterID).Error; err != nil {
		return fmt.Errorf("failed to load requester: %w", err)
	}

	workflowName := "Unknown"
	if execution.Workflow != nil {
		workflowName = execution.Workflow.Name
	}

	content := fmt.Sprintf(
		"**运维脚本执行审批请求**\n"+
			"> 工作流: %s\n"+
			"> 执行人: %s\n"+
			"> 时间: %s\n"+
			"> [立即审批](%s/approvals)",
		workflowName,
		requester.Username,
		time.Now().Format("2006-01-02 15:04:05"),
		s.platformURL,
	)

	msg := map[string]interface{}{
		"msgtype": "markdown",
		"markdown": map[string]interface{}{
			"content": content,
		},
	}

	return s.postToWecom(msg)
}

// SendApprovalResult sends an approval result notification to WeChat Work
func (s *ApprovalService) SendApprovalResult(executionID uint, approved bool, approverName string) error {
	if s.wecomWebhookURL == "" {
		return nil
	}

	action := "已批准"
	if !approved {
		action = "已拒绝"
	}

	content := fmt.Sprintf(
		"**工作流执行审批结果**\n"+
			"> 执行ID: %d\n"+
			"> 审批人: %s\n"+
			"> 结果: %s\n"+
			"> [查看详情](%s/workflows/%d/executions/%d)",
		executionID,
		approverName,
		action,
		s.platformURL,
		0, // workflow ID unknown here, link to approvals page
		executionID,
	)

	msg := map[string]interface{}{
		"msgtype": "markdown",
		"markdown": map[string]interface{}{
			"content": content,
		},
	}

	return s.postToWecom(msg)
}

// CreateApproval creates an approval record
func (s *ApprovalService) CreateApproval(executionID, workflowID, requesterID uint) (*models.Approval, error) {
	approval := &models.Approval{
		ExecutionID: executionID,
		WorkflowID:  workflowID,
		Status:      models.ApprovalStatusPending,
		RequesterID: requesterID,
	}

	if err := s.db.Create(approval).Error; err != nil {
		return nil, fmt.Errorf("failed to create approval: %w", err)
	}

	return approval, nil
}

// Approve approves an approval request
func (s *ApprovalService) Approve(approvalID, approverID uint, reason string) (*models.Approval, error) {
	var approval models.Approval
	if err := s.db.First(&approval, approvalID).Error; err != nil {
		return nil, fmt.Errorf("approval not found: %w", err)
	}

	if approval.Status != models.ApprovalStatusPending {
		return nil, fmt.Errorf("approval already %s", approval.Status)
	}

	updates := map[string]interface{}{
		"status":     models.ApprovalStatusApproved,
		"approver_id": approverID,
	}
	if reason != "" {
		updates["approval_reason"] = reason
	}

	if err := s.db.Model(&approval).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("failed to update approval: %w", err)
	}

	approval.Status = models.ApprovalStatusApproved
	approval.ApproverID = &approverID
	approval.ApprovalReason = reason

	return &approval, nil
}

// Reject rejects an approval request
func (s *ApprovalService) Reject(approvalID, approverID uint, reason string) (*models.Approval, error) {
	var approval models.Approval
	if err := s.db.First(&approval, approvalID).Error; err != nil {
		return nil, fmt.Errorf("approval not found: %w", err)
	}

	if approval.Status != models.ApprovalStatusPending {
		return nil, fmt.Errorf("approval already %s", approval.Status)
	}

	updates := map[string]interface{}{
		"status":     models.ApprovalStatusRejected,
		"approver_id": approverID,
	}
	if reason != "" {
		updates["approval_reason"] = reason
	}

	if err := s.db.Model(&approval).Updates(updates).Error; err != nil {
		return nil, fmt.Errorf("failed to update approval: %w", err)
	}

	approval.Status = models.ApprovalStatusRejected
	approval.ApproverID = &approverID
	approval.ApprovalReason = reason

	return &approval, nil
}

// ListApprovals lists approval records with optional filters and pagination
func (s *ApprovalService) ListApprovals(status string, requesterID, approverID uint, page, pageSize int) ([]models.ApprovalResponse, int64, error) {
	query := s.db.Model(&models.Approval{}).
		Preload("Workflow").
		Preload("Requester").
		Preload("Approver")

	if status != "" {
		query = query.Where("approvals.status = ?", status)
	}
	if requesterID > 0 {
		query = query.Where("approvals.requester_id = ?", requesterID)
	}
	if approverID > 0 {
		query = query.Where("approvals.approver_id = ?", approverID)
	}

	var total int64
	query.Count(&total)

	var approvals []models.Approval
	if err := query.
		Order("approvals.created_at DESC").
		Offset((page - 1) * pageSize).
		Limit(pageSize).
		Find(&approvals).Error; err != nil {
		return nil, 0, err
	}

	responses := make([]models.ApprovalResponse, len(approvals))
	for i, a := range approvals {
		responses[i] = a.ToResponse()
	}

	return responses, total, nil
}

// GetApproval retrieves a single approval record
func (s *ApprovalService) GetApproval(id uint) (*models.Approval, error) {
	var approval models.Approval
	if err := s.db.Preload("Workflow").Preload("Requester").Preload("Approver").First(&approval, id).Error; err != nil {
		return nil, err
	}
	return &approval, nil
}

// postToWecom sends a message to WeChat Work webhook
func (s *ApprovalService) postToWecom(msg map[string]interface{}) error {
	body, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("failed to marshal message: %w", err)
	}

	resp, err := http.Post(s.wecomWebhookURL, "application/json", bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("failed to post to wecom: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("wecom returned status: %d", resp.StatusCode)
	}

	return nil
}
