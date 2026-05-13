package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"som-platform/models"
	"som-platform/pkg/errors"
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

// ExecutionFilterParams represents query parameters for filtering executions
type ExecutionFilterParams struct {
	RangeStart string `form:"rangeStart"`
	RangeEnd   string `form:"rangeEnd"`
	Statuses   string `form:"statuses"`
	ScriptIDs  string `form:"scriptIds"`
	HostIDs    string `form:"hostIds"`
}

const maxFilterArraySize = 50

// ToExecutionFilter converts filter params to ExecutionFilter model
func (p ExecutionFilterParams) ToExecutionFilter() (models.ExecutionFilter, error) {
	f := models.ExecutionFilter{}

	// Parse time range
	if p.RangeStart != "" {
		if t, err := time.Parse(time.RFC3339, p.RangeStart); err == nil {
			f.RangeStart = t
		}
	}
	if p.RangeEnd != "" {
		if t, err := time.Parse(time.RFC3339, p.RangeEnd); err == nil {
			f.RangeEnd = t
		}
	}

	// Parse statuses (comma-separated)
	if p.Statuses != "" {
		parts := strings.Split(p.Statuses, ",")
		for _, s := range parts {
			s = strings.TrimSpace(s)
			if s != "" {
				f.Statuses = append(f.Statuses, s)
			}
		}
		if len(f.Statuses) > maxFilterArraySize {
			f.Statuses = f.Statuses[:maxFilterArraySize]
		}
	}

	// Parse script IDs (comma-separated)
	if p.ScriptIDs != "" {
		parts := strings.Split(p.ScriptIDs, ",")
		for _, s := range parts {
			s = strings.TrimSpace(s)
			if s != "" {
				if id, err := strconv.ParseUint(s, 10, 64); err == nil {
					f.ScriptIDs = append(f.ScriptIDs, uint(id))
				}
			}
		}
		if len(f.ScriptIDs) > maxFilterArraySize {
			f.ScriptIDs = f.ScriptIDs[:maxFilterArraySize]
		}
	}

	// Parse host IDs (comma-separated)
	if p.HostIDs != "" {
		parts := strings.Split(p.HostIDs, ",")
		for _, s := range parts {
			s = strings.TrimSpace(s)
			if s != "" {
				if id, err := strconv.ParseUint(s, 10, 64); err == nil {
					f.HostIDs = append(f.HostIDs, uint(id))
				}
			}
		}
		if len(f.HostIDs) > maxFilterArraySize {
			f.HostIDs = f.HostIDs[:maxFilterArraySize]
		}
	}

	return f, nil
}

// ListExecutions handles GET /api/v1/executions
func (c *ExecutionController) ListExecutions(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	// Parse filter parameters
	var filters models.ExecutionFilter
	filterParams := ExecutionFilterParams{
		RangeStart: ctx.Query("rangeStart"),
		RangeEnd:   ctx.Query("rangeEnd"),
		Statuses:   ctx.Query("statuses"),
		ScriptIDs:  ctx.Query("scriptIds"),
		HostIDs:    ctx.Query("hostIds"),
	}
	filters, _ = filterParams.ToExecutionFilter()

	items, total, err := c.execSvc.ListExecutionResponsesFiltered(filters, page, pageSize)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_EXECUTIONS", "Failed to list executions", errors.LayerHandler, requestIDStr))
		return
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
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	executionID := ctx.Param("executionId")
	if executionID == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "executionId is required", errors.LayerHandler, requestIDStr))
		return
	}

	execution, err := c.execSvc.GetExecution(executionID)
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_NOT_FOUND", "Execution not found", errors.LayerHandler, requestIDStr))
		return
	}

	hostExecutions, err := c.execSvc.GetHostExecutions(executionID)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_HOST_EXECUTIONS", "Failed to get host executions", errors.LayerHandler, requestIDStr))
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
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req SubmitExecutionRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	if req.Mode == "" {
		req.Mode = "serial"
	}
	if req.Mode != "serial" && req.Mode != "parallel" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_MODE", "Mode must be 'serial' or 'parallel'", errors.LayerHandler, requestIDStr))
		return
	}

	// Get user ID from context (set by JWT middleware)
	userID := ctx.MustGet("userId").(uint)

	// Submit execution (async)
	executionID, err := c.execSvc.SubmitExecution(req.ScriptID, req.HostIDs, userID, req.Mode)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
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
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	executionID := ctx.Param("executionId")
	if executionID == "" {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "executionId is required", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.execSvc.CancelExecution(executionID); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusBadRequest, domainErr)
		} else {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, gin.H{
		"executionId": executionID,
		"status":      "cancelled",
	})
}
