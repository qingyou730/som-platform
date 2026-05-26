package controllers

import (
	"context"
	"fmt"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// WorkflowExecutionController handles HTTP requests for workflow execution operations
type WorkflowExecutionController struct {
	svc          *services.WorkflowExecutionService
	approvalSvc  *services.ApprovalService
}

// NewWorkflowExecutionController creates a new WorkflowExecutionController
func NewWorkflowExecutionController(svc *services.WorkflowExecutionService, approvalSvc *services.ApprovalService) *WorkflowExecutionController {
	return &WorkflowExecutionController{svc: svc, approvalSvc: approvalSvc}
}

// StartExecution starts a workflow execution asynchronously
// POST /workflows/:id/execute
func (ctrl *WorkflowExecutionController) StartExecution(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse workflow ID
	workflowID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	// Get user ID from JWT
	userIDVal, exists := c.Get("userId")
	if !exists {
		response.Error(c, http.StatusUnauthorized, errors.New("ERR_UNAUTHORIZED", "user not authenticated", errors.LayerHandler, requestIDStr))
		return
	}
	userID := userIDVal.(uint)

	// Create execution record synchronously to get execution ID
	executionID, err := ctrl.svc.CreateExecution(uint(workflowID), userID)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	// Check if workflow requires approval (global flag)
	// Skip this check if the workflow has approval nodes in the canvas
	if ctrl.approvalSvc != nil {
		if wf, err := ctrl.svc.GetWorkflowByID(uint(workflowID)); err == nil && wf.RequiresApproval {
			// Check if there are approval nodes in the canvas
			hasApprovalNode := false
			var fullWorkflow models.Workflow
			if err := ctrl.svc.LoadFullWorkflow(uint(workflowID), &fullWorkflow); err == nil {
				for _, node := range fullWorkflow.Nodes {
					if node.NodeType == "approval" {
						hasApprovalNode = true
						break
					}
				}
			}

			if !hasApprovalNode {
				// No approval node in canvas, use global approval check
				ctrl.svc.UpdateExecutionStatus(executionID, models.WorkflowExecutionStatusPending, "pending_approval")

				approval, err := ctrl.approvalSvc.CreateApproval(executionID, uint(workflowID), userID)
				if err != nil {
					response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "failed to create approval record", errors.LayerHandler, requestIDStr))
					return
				}

				go func() {
					ctrl.approvalSvc.SendApprovalRequest(approval)
				}()

				response.Success(c, gin.H{
					"executionId": executionID,
					"status":      "pending_approval",
				})
				return
			}
			// Has approval node in canvas - let the execution engine handle it
		}
	}

	// Execute workflow asynchronously
	ctx := context.Background()
	go func() {
		defer func() {
			if r := recover(); r != nil {
				errMsg := fmt.Sprintf("panic in workflow execution goroutine: %v", r)
				fmt.Printf("[Workflow %d] %s\n", workflowID, errMsg)
				ctrl.svc.AppendLog(executionID, 0, "[WORKFLOW ERROR]", errMsg, "error", -1)
				ctrl.svc.UpdateExecutionStatus(executionID, models.WorkflowExecutionStatusFailed, errMsg)
			}
		}()

		err := ctrl.svc.ExecuteWorkflow(ctx, uint(workflowID), executionID, userID, func(logType string, content string, exitCode *int) {
			fmt.Printf("[Workflow %d] [%s] %s\n", workflowID, logType, content)
		})
		if err != nil {
			fmt.Printf("[Workflow %d] execution failed: %v\n", workflowID, err)
		}
	}()

	// Return execution ID immediately (202 Accepted pattern)
	response.Success(c, gin.H{
		"executionId": executionID,
	})
}

// StreamLogs handles SSE log streaming for a workflow execution
// GET /executions/:id/logs
func (ctrl *WorkflowExecutionController) StreamLogs(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse execution ID
	executionID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid execution id", errors.LayerHandler, requestIDStr))
		return
	}

	// Get execution to validate it exists
	execution, err := ctrl.svc.GetExecution(uint(executionID))
	if err != nil {
		response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "execution not found", errors.LayerHandler, requestIDStr))
		return
	}

	// Set SSE headers
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("Access-Control-Allow-Origin", "*")

	// Create a done channel to signal when execution completes
	done := c.Request.Context().Done()

	// Stream logs as SSE events
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	// Send initial execution status
	c.Writer.Write([]byte(fmt.Sprintf("event: status\ndata: {\"status\":\"%s\"}\n\n", execution.Status)))
	c.Writer.Flush()

	// Send existing logs on connect
	var lastLogID uint = 0
	for _, log := range execution.Logs {
		logJSON, _ := json.Marshal(log)
		c.Writer.Write([]byte(fmt.Sprintf("event: log\ndata: %s\n\n", logJSON)))
		c.Writer.Flush()
		if log.ID > lastLogID {
			lastLogID = log.ID
		}
	}

	for {
		select {
		case <-done:
			// Client disconnected
			return
		case <-ticker.C:
			// Refresh execution to get latest logs
			execution, err := ctrl.svc.GetExecution(uint(executionID))
			if err != nil {
				c.Writer.Write([]byte(fmt.Sprintf("event: error\ndata: {\"message\":\"failed to get execution\"}\n\n")))
				c.Writer.Flush()
				return
			}

			// Send new logs only
			for _, log := range execution.Logs {
				if log.ID > lastLogID {
					logJSON, _ := json.Marshal(log)
					c.Writer.Write([]byte(fmt.Sprintf("event: log\ndata: %s\n\n", logJSON)))
					c.Writer.Flush()
					lastLogID = log.ID
				}
			}
	// Send status update
			c.Writer.Write([]byte(fmt.Sprintf("event: status\ndata: {\"status\":\"%s\",\"currentNodeId\":%v}\n\n",
				execution.Status,
				execution.CurrentNodeID)))
			c.Writer.Flush()

			// Check if execution completed
			if execution.Status == models.WorkflowExecutionStatusCompleted || execution.Status == models.WorkflowExecutionStatusFailed {
				if execution.Result != "" {
					c.Writer.Write([]byte(fmt.Sprintf("event: result\ndata: {\"result\":\"%s\"}\n\n", execution.Result)))
					c.Writer.Flush()
				}
				// Send complete event so the frontend stops reconnecting
				c.Writer.Write([]byte(fmt.Sprintf("event: complete\ndata: {\"status\":\"%s\"}\n\n", execution.Status)))
				c.Writer.Flush()
				return
			}
		}
	}
}

// GetExecution retrieves a workflow execution by ID
// GET /executions/:id
func (ctrl *WorkflowExecutionController) GetExecution(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse execution ID
	executionID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid execution id", errors.LayerHandler, requestIDStr))
		return
	}

	execution, err := ctrl.svc.GetExecution(uint(executionID))
	if err != nil {
		response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "execution not found", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, execution.ToResponse())
}

// ListExecutions returns all executions for a workflow
// GET /workflows/:id/executions?type=full_chain
func (ctrl *WorkflowExecutionController) ListExecutions(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse workflow ID
	workflowID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid workflow id", errors.LayerHandler, requestIDStr))
		return
	}

	// Optional exec_type filter
	execType := c.Query("type")

	executions, err := ctrl.svc.ListExecutions(uint(workflowID), execType)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	responses := make([]models.WorkflowExecutionResponse, len(executions))
	for i, exec := range executions {
		responses[i] = exec.ToResponse()
	}

	response.Success(c, gin.H{
		"list":  responses,
		"total": len(responses),
	})
}

// GetNodeExecutions returns all node executions for a workflow execution
// GET /workflow-executions/:id/nodes
func (ctrl *WorkflowExecutionController) GetNodeExecutions(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse execution ID
	executionID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid execution id", errors.LayerHandler, requestIDStr))
		return
	}

	nodeExecs, err := ctrl.svc.GetNodeExecutionsByExecution(uint(executionID))
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	responses := make([]models.WorkflowNodeExecutionResponse, len(nodeExecs))
	for i, nodeExec := range nodeExecs {
		responses[i] = nodeExec.ToResponse()
	}

	response.Success(c, gin.H{
		"list":  responses,
		"total": len(responses),
	})
}

// GetNodeExecutionLogs returns all logs for a specific node in a workflow execution
// GET /workflow-executions/:id/nodes/:nodeId/logs
func (ctrl *WorkflowExecutionController) GetNodeExecutionLogs(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse execution ID
	executionID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid execution id", errors.LayerHandler, requestIDStr))
		return
	}

	// Parse node ID
	nodeID, err := strconv.ParseUint(c.Param("nodeId"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid node id", errors.LayerHandler, requestIDStr))
		return
	}

	logs, err := ctrl.svc.GetNodeExecutionLogs(uint(executionID), uint(nodeID))
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{
		"list":  logs,
		"total": len(logs),
	})
}

// GetNodeHistoricalLogs returns all historical logs for a node across all executions
// GET /workflows/nodes/:nodeId/historical-logs
func (ctrl *WorkflowExecutionController) GetNodeHistoricalLogs(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse node ID
	nodeID, err := strconv.ParseUint(c.Param("nodeId"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid node id", errors.LayerHandler, requestIDStr))
		return
	}

	logs, err := ctrl.svc.GetNodeHistoricalLogs(uint(nodeID))
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{
		"list":  logs,
		"total": len(logs),
	})
}

// ExecuteNode executes a single workflow node
// POST /workflow-nodes/:nodeId/execute
func (ctrl *WorkflowExecutionController) ExecuteNode(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	// Parse node ID
	nodeID, err := strconv.ParseUint(c.Param("nodeId"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid node id", errors.LayerHandler, requestIDStr))
		return
	}

	// Get user ID from JWT
	userIDVal, exists := c.Get("userId")
	if !exists {
		response.Error(c, http.StatusUnauthorized, errors.New("ERR_UNAUTHORIZED", "user not authenticated", errors.LayerHandler, requestIDStr))
		return
	}
	userID := userIDVal.(uint)

	// Execute single node asynchronously
	executionID, err := ctrl.svc.ExecuteSingleNode(uint(nodeID), userID)
	if err != nil {
		response.Error(c, http.StatusInternalServerError, errors.New("ERR_INTERNAL", err.Error(), errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{
		"executionId": executionID,
	})
}

// GetExecutionLogs returns ALL logs for an execution as JSON (REST fallback for SSE)
// GET /workflow-executions/:id/all-logs
func (ctrl *WorkflowExecutionController) GetExecutionLogs(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	executionID, err := strconv.ParseUint(c.Param("id"), 10, 32)
	if err != nil {
		response.Error(c, http.StatusBadRequest, errors.New("ERR_INVALID_PARAM", "invalid execution id", errors.LayerHandler, requestIDStr))
		return
	}

	execution, err := ctrl.svc.GetExecution(uint(executionID))
	if err != nil {
		response.Error(c, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "execution not found", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(c, gin.H{
		"logs": execution.Logs,
	})
}
