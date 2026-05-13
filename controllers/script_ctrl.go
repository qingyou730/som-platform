package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/services"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
)

// ScriptController handles script HTTP requests
type ScriptController struct {
	svc *services.ScriptService
}

func NewScriptController(svc *services.ScriptService) *ScriptController {
	return &ScriptController{svc: svc}
}

// CreateScriptRequest is the request body for creating a script
type CreateScriptRequest struct {
	Name        string `json:"name" binding:"required,min=1,max=64"`
	Description string `json:"description"` // max 256 chars
	Interpreter string `json:"interpreter" binding:"required,oneof=bash sh python3"`
	Content     string `json:"content" binding:"required"`
}

// ListScripts handles GET /api/v1/scripts
func (c *ScriptController) ListScripts(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
	interpreter := ctx.Query("interpreter")
	name := ctx.Query("name")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	scripts, total, err := c.svc.ListScripts(page, pageSize, interpreter, name)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_SCRIPTS", "Failed to list scripts", errors.LayerHandler, requestIDStr))
		return
	}

	items := make([]models.ScriptResponse, len(scripts))
	for i, s := range scripts {
		items[i] = s.ToResponse()
	}

	response.Success(ctx, gin.H{
		"items":    items,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// GetScript handles GET /api/v1/scripts/:id
func (c *ScriptController) GetScript(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SCRIPT_ID", "Invalid script ID", errors.LayerHandler, requestIDStr))
		return
	}

	script, err := c.svc.GetScript(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_SCRIPT_NOT_FOUND", "Script not found", errors.LayerHandler, requestIDStr))
		return
	}

	// Return full response with content
	response.Success(ctx, gin.H{
		"id":          script.ID,
		"name":        script.Name,
		"description": script.Description,
		"interpreter": script.Interpreter,
		"content":     script.Content,
		"size":        script.Size,
		"createdAt":   script.CreatedAt,
		"updatedAt":   script.UpdatedAt,
	})
}

// CreateScript handles POST /api/v1/scripts
func (c *ScriptController) CreateScript(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req CreateScriptRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	// Validate description length
	if len(req.Description) > 256 {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_DESCRIPTION_TOO_LONG", "Description must be 256 characters or less", errors.LayerHandler, requestIDStr))
		return
	}

	script, err := c.svc.CreateScript(req.Name, req.Description, req.Interpreter, req.Content)
	if err != nil {
		// Check for size limit error (application-level string comparison, not exposing raw error)
		if err.Error() == "script size exceeds 64KB limit" {
			response.Error(ctx, http.StatusRequestEntityTooLarge, errors.New("ERR_SCRIPT_TOO_LARGE", "Script size exceeds 64KB limit", errors.LayerHandler, requestIDStr))
			return
		}
		if err.Error() == "invalid interpreter: must be one of bash, sh, python3" {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_INTERPRETER", err.Error(), errors.LayerHandler, requestIDStr))
			return
		}
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, script.ToResponse())
}

// UpdateScript handles PUT /api/v1/scripts/:id
func (c *ScriptController) UpdateScript(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SCRIPT_ID", "Invalid script ID", errors.LayerHandler, requestIDStr))
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	// Validate description length if present
	if desc, ok := updates["description"].(string); ok {
		if len(desc) > 256 {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_DESCRIPTION_TOO_LONG", "Description must be 256 characters or less", errors.LayerHandler, requestIDStr))
			return
		}
	}

	// Validate interpreter if present
	if interp, ok := updates["interpreter"].(string); ok {
		if !models.ValidateInterpreter(interp) {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_INTERPRETER", "Invalid interpreter: must be one of bash, sh, python3", errors.LayerHandler, requestIDStr))
			return
		}
	}

	if err := c.svc.UpdateScript(uint(id), updates); err != nil {
		if err.Error() == "script size exceeds 64KB limit" {
			response.Error(ctx, http.StatusRequestEntityTooLarge, errors.New("ERR_SCRIPT_TOO_LARGE", err.Error(), errors.LayerHandler, requestIDStr))
			return
		}
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, nil)
}

// DeleteScript handles DELETE /api/v1/scripts/:id
func (c *ScriptController) DeleteScript(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_SCRIPT_ID", "Invalid script ID", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.svc.DeleteScript(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, nil)
}
