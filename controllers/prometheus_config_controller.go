package controllers

import (
	stderrors "errors"
	"net/url"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// PrometheusConfigController handles HTTP requests for Prometheus configuration
type PrometheusConfigController struct {
	svc *services.PrometheusConfigService
}

// NewPrometheusConfigController creates a new PrometheusConfigController
func NewPrometheusConfigController(svc *services.PrometheusConfigService) *PrometheusConfigController {
	return &PrometheusConfigController{svc: svc}
}

// List handles GET /api/v1/monitoring/configs
// Returns all Prometheus configurations
func (ctrl *PrometheusConfigController) List(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	configs, err := ctrl.svc.List()
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	// Convert to response format
	var responses []models.PrometheusConfigResponse
	for _, cfg := range configs {
		responses = append(responses, cfg.ToResponse())
	}

	response.Success(c, responses)
}

// Get handles GET /api/v1/monitoring/configs/:id
// Returns a single Prometheus configuration by ID
func (ctrl *PrometheusConfigController) Get(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_CONFIG_ID", "invalid config id", errors.LayerHandler, requestIDStr));
		return
	}

	config, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		response.Error(c, 404, errors.New("ERR_CONFIG_NOT_FOUND", "prometheus config not found", errors.LayerHandler, requestIDStr));
		return
	}

	response.Success(c, config.ToResponse())
}

// CreateRequest represents the request body for creating a Prometheus config
type CreatePrometheusConfigRequest struct {
	Name        string   `json:"name" binding:"required,max=100"`
	Environment string   `json:"environment" binding:"required,oneof=dev staging prod"`
	ClusterID   uint     `json:"clusterId" binding:"required"`
	URL         string   `json:"url" binding:"required"`
	GrafanaURL  string   `json:"grafanaUrl"`
	Description string   `json:"description"`
	Labels      []string `json:"labels"`
	IsDefault   bool     `json:"isDefault"`
}

// Create handles POST /api/v1/monitoring/configs
// Creates a new Prometheus configuration
func (ctrl *PrometheusConfigController) Create(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	var req CreatePrometheusConfigRequest
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}

	// Validate URL format
	if _, err := url.ParseRequestURI(req.URL); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_URL", "invalid URL format", errors.LayerHandler, requestIDStr));
		return
	}

	createdBy := c.MustGet("userId").(uint)

	config := &models.PrometheusConfig{
		Name:        req.Name,
		Environment: req.Environment,
		ClusterID:   req.ClusterID,
		URL:         req.URL,
		GrafanaURL:  req.GrafanaURL,
		Description: req.Description,
		Labels:      req.Labels,
		IsDefault:   req.IsDefault,
		CreatedBy:   createdBy,
	}

	if err := ctrl.svc.Create(config); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	response.Success(c, config.ToResponse())
}

// Update handles PUT /api/v1/monitoring/configs/:id
// Updates an existing Prometheus configuration
func (ctrl *PrometheusConfigController) Update(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_CONFIG_ID", "invalid config id", errors.LayerHandler, requestIDStr));
		return
	}

	var req map[string]interface{}
	if err := c.ShouldBind(&req); err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr));
		return
	}

	// Validate URL if provided
	if urlStr, ok := req["url"].(string); ok && urlStr != "" {
		if _, err := url.ParseRequestURI(urlStr); err != nil {
			response.Error(c, 400, errors.New("ERR_INVALID_URL", "invalid URL format", errors.LayerHandler, requestIDStr));
			return
		}
	}

	// Validate environment if provided
	if env, ok := req["environment"].(string); ok && env != "" {
		if env != "dev" && env != "staging" && env != "prod" {
			response.Error(c, 400, errors.New("ERR_INVALID_ENVIRONMENT", "environment must be one of: dev, staging, prod", errors.LayerHandler, requestIDStr));
			return
		}
	}

	if err := ctrl.svc.Update(uint(id), req); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	// Fetch updated config
	config, err := ctrl.svc.GetByID(uint(id))
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	response.Success(c, config.ToResponse())
}

// Delete handles DELETE /api/v1/monitoring/configs/:id
// Soft-deletes a Prometheus configuration
func (ctrl *PrometheusConfigController) Delete(c *gin.Context) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		response.Error(c, 400, errors.New("ERR_INVALID_CONFIG_ID", "invalid config id", errors.LayerHandler, requestIDStr));
		return
	}

	if err := ctrl.svc.Delete(uint(id)); err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(c, 500, domainErr);
		} else {
			response.Error(c, 500, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, requestIDStr));
		}
		return
	}

	response.Success(c, nil)
}
