package controllers

import (
	"context"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"
	"som-platform/crypto"

	"github.com/gin-gonic/gin"
)

// ApprovalController handles HTTP requests for approval operations
type ApprovalController struct {
	approvalSvc    *services.ApprovalService
	workflowExecSvc *services.WorkflowExecutionService
	wecomToken      string
	wecomAESKey     string
}

// NewApprovalController creates a new ApprovalController
func NewApprovalController(approvalSvc *services.ApprovalService, workflowExecSvc *services.WorkflowExecutionService, wecomToken, wecomAESKey string) *ApprovalController {
	return &ApprovalController{
		approvalSvc:     approvalSvc,
		workflowExecSvc: workflowExecSvc,
		wecomToken:      wecomToken,
		wecomAESKey:     wecomAESKey,
	}
}

// List returns a paginated list of approval records
// GET /api/v1/approvals?status=pending&page=1&pageSize=10
func (ctrl *ApprovalController) List(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	status := c.Query("status")
	requesterIDStr := c.Query("requesterId")
	approverIDStr := c.Query("approverId")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "10"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 10
	}

	var requesterID, approverID uint
	if requesterIDStr != "" {
		id, err := strconv.ParseUint(requesterIDStr, 10, 32)
		if err != nil {
			response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid requesterId", errors.LayerHandler, requestIDStr))
			return
		}
		requesterID = uint(id)
	}
	if approverIDStr != "" {
		id, err := strconv.ParseUint(approverIDStr, 10, 32)
		if err != nil {
			response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid approverId", errors.LayerHandler, requestIDStr))
			return
		}
		approverID = uint(id)
	}

	approvals, total, err := ctrl.approvalSvc.ListApprovals(status, requesterID, approverID, page, pageSize)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{
		"list":  approvals,
		"total": total,
	})
}

// Get returns a single approval record
// GET /api/v1/approvals/:id
func (ctrl *ApprovalController) Get(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid approval id", errors.LayerHandler, requestIDStr))
		return
	}

	approval, err := ctrl.approvalSvc.GetApproval(uint(id))
	if err != nil {
		response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "approval not found", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, approval.ToResponse())
}

// Approve approves a pending approval request and triggers workflow execution
// POST /api/v1/approvals/:id/approve
func (ctrl *ApprovalController) Approve(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid approval id", errors.LayerHandler, requestIDStr))
		return
	}

	userIDVal, exists := c.Get("userId")
	if !exists {
		response.Error(c, http.StatusUnauthorized, errors.New("ERR_UNAUTHORIZED", "user not authenticated", errors.LayerHandler, requestIDStr))
		return
	}
	userID := userIDVal.(uint)

	var req struct {
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		req.Reason = ""
	}

	approval, err := ctrl.approvalSvc.Approve(uint(id), userID, req.Reason)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_APPROVE", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Get the user name for notification
	ctrl.approvalSvc.GetApproval(uint(id)) // already loaded

	// Trigger workflow execution or resume based on whether it's a node-level approval
	go func() {
		approval, _ := ctrl.approvalSvc.GetApproval(uint(id))
		if approval == nil {
			return
		}

		if approval.NodeID != nil && *approval.NodeID > 0 {
			// Node-level approval: resume the existing execution
			err := ctrl.workflowExecSvc.ResumeExecution(approval.ExecutionID, userID)
			if err != nil {
				fmt.Printf("[Resume] Failed to resume execution %d: %v\n", approval.ExecutionID, err)
			}
		} else {
			// Workflow-level approval: create a new execution
			executionID, err := ctrl.workflowExecSvc.CreateExecution(approval.WorkflowID, userID)
			if err != nil {
				return
			}

			ctx := context.Background()
			err = ctrl.workflowExecSvc.ExecuteWorkflow(ctx, approval.WorkflowID, executionID, userID, func(logType string, content string, exitCode *int) {
				fmt.Printf("[Approved Workflow %d] [%s] %s\n", approval.WorkflowID, logType, content)
			})
			if err != nil {
				fmt.Printf("[Approved Workflow %d] execution failed: %v\n", approval.WorkflowID, err)
			}
		}

		ctrl.approvalSvc.SendApprovalResult(approval.ExecutionID, true, fmt.Sprintf("user-%d", userID))
	}()

	response.Success(c, gin.H{
		"approvalId": approval.ID,
		"status":     approval.Status,
	})
}

// Reject rejects a pending approval request
// POST /api/v1/approvals/:id/reject
func (ctrl *ApprovalController) Reject(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	id, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid approval id", errors.LayerHandler, requestIDStr))
		return
	}

	userIDVal, exists := c.Get("userId")
	if !exists {
		response.Error(c, http.StatusUnauthorized, errors.New("ERR_UNAUTHORIZED", "user not authenticated", errors.LayerHandler, requestIDStr))
		return
	}
	userID := userIDVal.(uint)

	var req struct {
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		req.Reason = ""
	}

	approval, err := ctrl.approvalSvc.Reject(uint(id), userID, req.Reason)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_REJECT", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Send rejection notification
	go func() {
		ctrl.approvalSvc.SendApprovalResult(approval.ExecutionID, false, fmt.Sprintf("user-%d", userID))
	}()

	response.Success(c, gin.H{
		"approvalId": approval.ID,
		"status":     approval.Status,
	})
}

// WeComCallback handles WeChat Work callback for approval webhook verification
// POST /api/v1/webhooks/workweixin/approval
func (ctrl *ApprovalController) WeComCallback(c *gin.Context) {
	// Parse query parameters for URL verification (GET request)
	if c.Request.Method == "GET" {
		msgSignature := c.Query("msg_signature")
		timestamp := c.Query("timestamp")
		nonce := c.Query("nonce")
		echostr := c.Query("echostr")

		if msgSignature != "" && echostr != "" {
			// Verify signature
			if !crypto.VerifyCallback(ctrl.wecomToken, msgSignature, timestamp, nonce, echostr) {
				c.String(http.StatusForbidden, "signature verification failed")
				return
			}

			// Decrypt echostr
			decrypted, err := crypto.DecryptEchoStr(ctrl.wecomAESKey, echostr)
			if err != nil {
				c.String(http.StatusForbidden, fmt.Sprintf("decryption failed: %v", err))
				return
			}

			c.String(http.StatusOK, decrypted)
			return
		}
	}

	// POST: handle actual callback with XML body
	msgSignature := c.Query("msg_signature")
	timestamp := c.Query("timestamp")
	nonce := c.Query("nonce")

	if msgSignature == "" {
		c.String(http.StatusBadRequest, "missing msg_signature")
		return
	}

	// Parse XML body
	var callback crypto.WxCallback
	if err := c.ShouldBindXML(&callback); err != nil {
		c.String(http.StatusBadRequest, fmt.Sprintf("invalid XML: %v", err))
		return
	}

	// Verify signature
	if !crypto.VerifyCallback(ctrl.wecomToken, msgSignature, timestamp, nonce, callback.Encrypt) {
		c.String(http.StatusForbidden, "signature verification failed")
		return
	}

	// Decrypt
	decrypted, err := crypto.DecryptCallback(ctrl.wecomAESKey, callback.Encrypt)
	if err != nil {
		c.String(http.StatusForbidden, fmt.Sprintf("decryption failed: %v", err))
		return
	}

	// 企微回调内容格式：<xml><ToUserName><![CDATA[wx...]]></ToUserName><FromUserName><![CDATA[...]]></FromUserName>
	// <CreateTime>...</CreateTime><MsgType><![CDATA[event]]></MsgType><Event><![CDATA[approval]]></Event>
	// <ApprovalInfo>...</ApprovalInfo></xml>
	// 目前简单返回成功，后续可以解析具体审批结果
	// 对于复杂场景，将根据 xml 中的 ApprovalInfo.SpStatus 来判断

	fmt.Printf("[WeCom Callback] Received: %s\n", decrypted)

	// Generate success response
	replyEncrypt, err := crypto.EncryptReply(ctrl.wecomAESKey, "ok", callback.ToUserName)
	if err != nil {
		c.String(http.StatusInternalServerError, fmt.Sprintf("encryption failed: %v", err))
		return
	}

	newTimestamp := fmt.Sprintf("%d", time.Now().Unix())
	signature := crypto.GenerateSignature(ctrl.wecomToken, newTimestamp, nonce, replyEncrypt)

	reply := crypto.WxCallbackReply{
		Encrypt:      replyEncrypt,
		MsgSignature: signature,
		TimeStamp:    newTimestamp,
		Nonce:        nonce,
	}

	c.XML(http.StatusOK, reply)
}
