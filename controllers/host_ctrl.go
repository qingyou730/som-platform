package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"
	"strings"

	"som-platform/services"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
)

// HostController handles host HTTP requests
type HostController struct {
	svc *services.HostService
}

func NewHostController(svc *services.HostService) *HostController {
	return &HostController{svc: svc}
}

// CreateHostRequest is the request body for creating a host
type CreateHostRequest struct {
	Name          string   `json:"name" binding:"required,min=1,max=64"`
	Hostname      string   `json:"hostname" binding:"required"` // IP or DNS
	Port          int      `json:"port"`                         // default 22
	Tags          []string `json:"tags"`                        // max 10
	DefaultCredID *uint    `json:"defaultCredId"`
}

// ListHosts handles GET /api/v1/hosts
func (c *HostController) ListHosts(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
	tagsParam := ctx.Query("tags") // comma-separated
	name := ctx.Query("name")

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	var tags []string
	if tagsParam != "" {
		for _, t := range splitAndTrim(tagsParam, ",") {
			if t != "" {
				tags = append(tags, t)
			}
		}
	}

	hosts, total, err := c.svc.ListHosts(page, pageSize, tags, name)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_LIST_HOSTS", "Failed to list hosts", errors.LayerHandler, requestIDStr))
		return
	}

	items := make([]interface{}, len(hosts))
	for i, h := range hosts {
		items[i] = h.ToResponse()
	}

	response.Success(ctx, gin.H{
		"items":    items,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// GetHost handles GET /api/v1/hosts/:id
func (c *HostController) GetHost(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_HOST_ID", "Invalid host ID", errors.LayerHandler, requestIDStr))
		return
	}

	host, err := c.svc.GetHost(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, errors.New("ERR_HOST_NOT_FOUND", "Host not found", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, host.ToResponse())
}

// CreateHost handles POST /api/v1/hosts
func (c *HostController) CreateHost(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req CreateHostRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	// Default port to 22 if not specified
	port := req.Port
	if port == 0 {
		port = 22
	}

	// Validate port range
	if port < 1 || port > 65535 {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PORT", "Port must be between 1 and 65535", errors.LayerHandler, requestIDStr))
		return
	}

	// Limit tags to 10
	if len(req.Tags) > 10 {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_TOO_MANY_TAGS", "Maximum 10 tags allowed", errors.LayerHandler, requestIDStr))
		return
	}

	host, err := c.svc.CreateHost(req.Name, req.Hostname, port, req.Tags, req.DefaultCredID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, host.ToResponse())
}

// UpdateHost handles PUT /api/v1/hosts/:id
func (c *HostController) UpdateHost(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_HOST_ID", "Invalid host ID", errors.LayerHandler, requestIDStr))
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request", errors.LayerHandler, requestIDStr))
		return
	}

	// Validate port if present
	if port, ok := updates["port"].(float64); ok {
		if port < 1 || port > 65535 {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_PORT", "Port must be between 1 and 65535", errors.LayerHandler, requestIDStr))
			return
		}
		updates["port"] = int(port)
	}

	// Validate tags count if present
	if tags, ok := updates["tags"].([]interface{}); ok {
		if len(tags) > 10 {
			response.Error(ctx, http.StatusBadRequest, errors.New("ERR_TOO_MANY_TAGS", "Maximum 10 tags allowed", errors.LayerHandler, requestIDStr))
			return
		}
	}

	if err := c.svc.UpdateHost(uint(id), updates); err != nil {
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

// DeleteHost handles DELETE /api/v1/hosts/:id
func (c *HostController) DeleteHost(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_HOST_ID", "Invalid host ID", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.svc.DeleteHost(uint(id)); err != nil {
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

// TestHostConnection handles POST /api/v1/hosts/:id/test
func (c *HostController) TestHostConnection(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_HOST_ID", "Invalid host ID", errors.LayerHandler, requestIDStr))
		return
	}

	result, err := c.svc.TestHostConnection(uint(id))
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr))
		}
		return
	}

	response.Success(ctx, result)
}

// BatchTestHosts handles POST /api/v1/hosts/batch-test
func (c *HostController) BatchTestHosts(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req struct {
		HostIDs []uint `json:"hostIds" binding:"required"`
	}

	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "Invalid request: hostIds required", errors.LayerHandler, requestIDStr))
		return
	}

	if len(req.HostIDs) == 0 {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "At least one host ID required", errors.LayerHandler, requestIDStr))
		return
	}

	// Limit batch size
	if len(req.HostIDs) > 100 {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_BATCH_TOO_LARGE", "Maximum 100 hosts per batch test", errors.LayerHandler, requestIDStr))
		return
	}

	results := c.svc.BatchTestHosts(req.HostIDs)

	response.Success(ctx, gin.H{
		"results": results,
	})
}

// splitAndTrim splits a string by separator and trims whitespace from each part
func splitAndTrim(s, sep string) []string {
	parts := strings.Split(s, sep)
	for i, p := range parts {
		parts[i] = strings.TrimSpace(p)
	}
	return parts
}
