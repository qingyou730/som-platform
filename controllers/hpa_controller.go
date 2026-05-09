package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

// HPAController handles K8s HPA HTTP requests
type HPAController struct {
	svc *services.HPAService
}

// NewHPAController creates a new HPAController
func NewHPAController(svc *services.HPAService) *HPAController {
	return &HPAController{svc: svc}
}

// ==================== HPA Endpoints (HPA-01, HPA-02, HPA-03, HPA-04) ====================

// ListHPAs handles GET /api/v1/k8s/clusters/:cluster_id/hpas
// Query params: namespace (required)
func (c *HPAController) ListHPAs(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Query("namespace")
	if namespace == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace query param is required", errors.LayerHandler, requestIDStr))
		return
	}

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")

	hpas, err := c.svc.ListHPAs(ctx.Request.Context(), clusterID, namespace, limit, continueToken)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, hpas)
}

// GetHPA handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name
func (c *HPAController) GetHPA(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	name := ctx.Param("name")

	if namespace == "" || name == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and name are required", errors.LayerHandler, requestIDStr))
		return
	}

	hpa, err := c.svc.GetHPA(ctx.Request.Context(), clusterID, namespace, name)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, hpa)
}

// UpdateHPA handles PATCH /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name
// Accepts JSON body with optional fields: minReplicas, maxReplicas, targetCPUPercent, targetMemoryPercent
func (c *HPAController) UpdateHPA(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	name := ctx.Param("name")

	if namespace == "" || name == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and name are required", errors.LayerHandler, requestIDStr))
		return
	}

	var req services.UpdateHPASpecRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "请求参数无效", errors.LayerHandler, requestIDStr))
		return
	}

	hpa, err := c.svc.UpdateHPASpec(ctx.Request.Context(), clusterID, namespace, name, &req)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, hpa)
}
