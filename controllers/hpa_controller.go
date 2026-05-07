package controllers

import (
	"net/http"
	"strconv"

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
		response.Error(ctx, http.StatusBadRequest, "namespace query param is required")
		return
	}

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")

	hpas, err := c.svc.ListHPAs(clusterID, namespace, limit, continueToken)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "failed to list HPAs: "+err.Error())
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
		response.Error(ctx, http.StatusBadRequest, "namespace and name are required")
		return
	}

	hpa, err := c.svc.GetHPA(clusterID, namespace, name)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "failed to get HPA: "+err.Error())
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
		response.Error(ctx, http.StatusBadRequest, "namespace and name are required")
		return
	}

	var req services.UpdateHPASpecRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "invalid request body: "+err.Error())
		return
	}

	hpa, err := c.svc.UpdateHPASpec(clusterID, namespace, name, &req)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "failed to update HPA: "+err.Error())
		return
	}

	response.Success(ctx, hpa)
}