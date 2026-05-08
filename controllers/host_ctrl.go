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
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
	tagsParam := ctx.Query("tags") // comma-separated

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

	hosts, total, err := c.svc.ListHosts(page, pageSize, tags)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list hosts")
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
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
		return
	}

	host, err := c.svc.GetHost(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, "Host not found")
		return
	}

	response.Success(ctx, host.ToResponse())
}

// CreateHost handles POST /api/v1/hosts
func (c *HostController) CreateHost(ctx *gin.Context) {
	var req CreateHostRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "请求参数无效")
		return
	}

	// Default port to 22 if not specified
	port := req.Port
	if port == 0 {
		port = 22
	}

	// Validate port range
	if port < 1 || port > 65535 {
		response.Error(ctx, http.StatusBadRequest, "Port must be between 1 and 65535")
		return
	}

	// Limit tags to 10
	if len(req.Tags) > 10 {
		response.Error(ctx, http.StatusBadRequest, "Maximum 10 tags allowed")
		return
	}

	host, err := c.svc.CreateHost(req.Name, req.Hostname, port, req.Tags, req.DefaultCredID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr.Message)
		} else {
			response.Error(ctx, http.StatusInternalServerError, "系统内部错误，请稍后重试")
		}
		return
	}

	response.Success(ctx, host.ToResponse())
}

// UpdateHost handles PUT /api/v1/hosts/:id
func (c *HostController) UpdateHost(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
		return
	}

	var updates map[string]interface{}
	if err := ctx.ShouldBindJSON(&updates); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	// Validate port if present
	if port, ok := updates["port"].(float64); ok {
		if port < 1 || port > 65535 {
			response.Error(ctx, http.StatusBadRequest, "Port must be between 1 and 65535")
			return
		}
		updates["port"] = int(port)
	}

	// Validate tags count if present
	if tags, ok := updates["tags"].([]interface{}); ok {
		if len(tags) > 10 {
			response.Error(ctx, http.StatusBadRequest, "Maximum 10 tags allowed")
			return
		}
	}

	if err := c.svc.UpdateHost(uint(id), updates); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr.Message)
		} else {
			response.Error(ctx, http.StatusInternalServerError, "系统内部错误，请稍后重试")
		}
		return
	}

	response.Success(ctx, nil)
}

// DeleteHost handles DELETE /api/v1/hosts/:id
func (c *HostController) DeleteHost(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
		return
	}

	if err := c.svc.DeleteHost(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr.Message)
		} else {
			response.Error(ctx, http.StatusInternalServerError, "系统内部错误，请稍后重试")
		}
		return
	}

	response.Success(ctx, nil)
}

// TestHostConnection handles POST /api/v1/hosts/:id/test
func (c *HostController) TestHostConnection(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
		return
	}

	result, err := c.svc.TestHostConnection(uint(id))
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr.Message)
		} else {
			response.Error(ctx, http.StatusInternalServerError, "系统内部错误，请稍后重试")
		}
		return
	}

	response.Success(ctx, result)
}

// BatchTestHosts handles POST /api/v1/hosts/batch-test
func (c *HostController) BatchTestHosts(ctx *gin.Context) {
	var req struct {
		HostIDs []uint `json:"hostIds" binding:"required"`
	}

	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request: hostIds required")
		return
	}

	if len(req.HostIDs) == 0 {
		response.Error(ctx, http.StatusBadRequest, "At least one host ID required")
		return
	}

	// Limit batch size
	if len(req.HostIDs) > 100 {
		response.Error(ctx, http.StatusBadRequest, "Maximum 100 hosts per batch test")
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