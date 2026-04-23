package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// ExecutionController handles execution HTTP requests
type ExecutionController struct {
	execSvc *services.ExecutionService
}

func NewExecutionController(execSvc *services.ExecutionService) *ExecutionController {
	return &ExecutionController{execSvc: execSvc}
}

// SubmitExecutionRequest is the request body for submitting an execution
type SubmitExecutionRequest struct {
	ScriptID uint   `json:"scriptId" binding:"required"`
	HostIDs  []uint `json:"hostIds" binding:"required,min=1"`
	Mode     string `json:"mode"` // "serial" (default)
}

// ListExecutions handles GET /api/v1/executions
func (c *ExecutionController) ListExecutions(ctx *gin.Context) {
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	executions, total, err := c.execSvc.ListExecutions(page, pageSize)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list executions")
		return
	}

	items := make([]models.ExecutionResponse, len(executions))
	for i, exec := range executions {
		items[i] = exec.ToResponse()
	}

	response.Success(ctx, gin.H{
		"items":    items,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// GetExecution handles GET /api/v1/executions/:executionId
func (c *ExecutionController) GetExecution(ctx *gin.Context) {
	executionID := ctx.Param("executionId")
	if executionID == "" {
		response.Error(ctx, http.StatusBadRequest, "executionId is required")
		return
	}

	execution, err := c.execSvc.GetExecution(executionID)
	if err != nil {
		response.Error(ctx, http.StatusNotFound, "Execution not found")
		return
	}

	hostExecutions, err := c.execSvc.GetHostExecutions(executionID)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to get host executions")
		return
	}

	hostItems := make([]models.HostExecutionResponse, len(hostExecutions))
	for i, he := range hostExecutions {
		hostItems[i] = he.ToResponse()
	}

	response.Success(ctx, gin.H{
		"execution":      execution.ToResponse(),
		"hostExecutions": hostItems,
	})
}

// SubmitExecution handles POST /api/v1/executions
// Returns 202 immediately per D-03
func (c *ExecutionController) SubmitExecution(ctx *gin.Context) {
	var req SubmitExecutionRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request: "+err.Error())
		return
	}

	if req.Mode == "" {
		req.Mode = "serial"
	}
	if req.Mode != "serial" && req.Mode != "parallel" {
		response.Error(ctx, http.StatusBadRequest, "Mode must be 'serial' or 'parallel'")
		return
	}

	// Get user ID from context (set by JWT middleware)
	userID := ctx.MustGet("userId").(uint)

	// Submit execution (async)
	executionID, err := c.execSvc.SubmitExecution(req.ScriptID, req.HostIDs, userID, req.Mode)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to submit execution: "+err.Error())
		return
	}

	// Return 202 Accepted per D-03
	ctx.JSON(http.StatusAccepted, gin.H{
		"code":    202,
		"message": "Execution submitted",
		"data": gin.H{
			"executionId": executionID,
		},
	})
}

// CancelExecution handles DELETE /api/v1/executions/:executionId
func (c *ExecutionController) CancelExecution(ctx *gin.Context) {
	executionID := ctx.Param("executionId")
	if executionID == "" {
		response.Error(ctx, http.StatusBadRequest, "executionId is required")
		return
	}

	if err := c.execSvc.CancelExecution(executionID); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Failed to cancel execution: "+err.Error())
		return
	}

	response.Success(ctx, gin.H{
		"executionId": executionID,
		"status":      "cancelled",
	})
}
