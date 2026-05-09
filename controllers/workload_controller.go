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

// WorkloadController handles K8s workload HTTP requests
type WorkloadController struct {
	svc *services.WorkloadService
}

// NewWorkloadController creates a new WorkloadController
func NewWorkloadController(svc *services.WorkloadService) *WorkloadController {
	return &WorkloadController{svc: svc}
}

// parseClusterID extracts and validates cluster_id from URL params
func parseClusterID(ctx *gin.Context) (uint, bool) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)
	id, err := strconv.ParseUint(ctx.Param("cluster_id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_CLUSTER_ID", "invalid cluster_id", errors.LayerHandler, requestIDStr))
		return 0, false
	}
	return uint(id), true
}

// ==================== Cluster Overview Endpoints (OVERVIEW-01, OVERVIEW-02, OVERVIEW-03) ====================

// GetClusterOverview handles GET /api/v1/k8s/clusters/:cluster_id/overview
func (c *WorkloadController) GetClusterOverview(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	overview, err := c.svc.GetClusterOverview(clusterID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, overview)
}

// ListNodes handles GET /api/v1/k8s/clusters/:cluster_id/nodes
func (c *WorkloadController) ListNodes(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	nodes, err := c.svc.ListNodes(clusterID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, nodes)
}

// ListNamespaces handles GET /api/v1/k8s/clusters/:cluster_id/namespaces
func (c *WorkloadController) ListNamespaces(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespaces, err := c.svc.ListNamespaces(clusterID)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, namespaces)
}

// ==================== Pod Endpoints (WORKLOAD-01, WORKLOAD-02) ====================

// ListPods handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods
func (c *WorkloadController) ListPods(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	// Empty namespace is allowed - service layer will interpret as NamespaceAll ("*") to list across all namespaces

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")
	fieldSelector := ctx.Query("fieldSelector")
	labelSelector := ctx.Query("labelSelector")

	pods, err := c.svc.ListPods(clusterID, namespace, limit, continueToken, fieldSelector, labelSelector)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, pods)
}

// GetPod handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod
func (c *WorkloadController) GetPod(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	podName := ctx.Param("pod")

	if namespace == "" || podName == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and pod are required", errors.LayerHandler, requestIDStr))
		return
	}

	pod, err := c.svc.GetPod(clusterID, namespace, podName)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, pod)
}

// ==================== Deployment Endpoints (WORKLOAD-03, WORKLOAD-04) ====================

// ListDeployments handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments
func (c *WorkloadController) ListDeployments(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	// Empty namespace is allowed - service layer will interpret as NamespaceAll ("*") to list across all namespaces

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")
	fieldSelector := ctx.Query("fieldSelector")
	labelSelector := ctx.Query("labelSelector")

	deployments, err := c.svc.ListDeployments(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, deployments)
}

// GetDeployment handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment
func (c *WorkloadController) GetDeployment(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	deploymentName := ctx.Param("deployment")

	if namespace == "" || deploymentName == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and deployment are required", errors.LayerHandler, requestIDStr))
		return
	}

	deployment, err := c.svc.GetDeployment(clusterID, namespace, deploymentName)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, deployment)
}

// ==================== Service Endpoints (WORKLOAD-05) ====================

// ListServices handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/services
func (c *WorkloadController) ListServices(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	// Empty namespace is allowed - service layer will interpret as NamespaceAll ("*") to list across all namespaces

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")
	fieldSelector := ctx.Query("fieldSelector")
	labelSelector := ctx.Query("labelSelector")

	svcs, err := c.svc.ListServices(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, svcs)
}

// GetService handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/services/:service
func (c *WorkloadController) GetService(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	serviceName := ctx.Param("service")

	if namespace == "" || serviceName == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and service are required", errors.LayerHandler, requestIDStr))
		return
	}

	svc, err := c.svc.GetService(clusterID, namespace, serviceName)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, svc)
}

// ==================== ConfigMap/Secret Endpoints (WORKLOAD-06) ====================

// ListConfigMaps handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/configmaps
func (c *WorkloadController) ListConfigMaps(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	// Empty namespace is allowed - service layer will interpret as NamespaceAll ("*") to list across all namespaces

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")
	fieldSelector := ctx.Query("fieldSelector")
	labelSelector := ctx.Query("labelSelector")

	configmaps, err := c.svc.ListConfigMaps(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, configmaps)
}

// ListSecrets handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/secrets
func (c *WorkloadController) ListSecrets(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	// Empty namespace is allowed - service layer will interpret as NamespaceAll ("*") to list across all namespaces

	// Parse query parameters
	limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
	continueToken := ctx.Query("continue")
	fieldSelector := ctx.Query("fieldSelector")
	labelSelector := ctx.Query("labelSelector")

	secrets, err := c.svc.ListSecrets(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr)
		} else {
			response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
		}
		return
	}

	response.Success(ctx, secrets)
}

// ==================== Log Streaming Endpoint (LOGS-01, LOGS-02, LOGS-03) ====================

// StreamPodLogs handles GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod/logs/stream
func (c *WorkloadController) StreamPodLogs(ctx *gin.Context) {
	clusterID, ok := parseClusterID(ctx)
	if !ok {
		return
	}

	namespace := ctx.Param("namespace")
	podName := ctx.Param("pod")

	if namespace == "" || podName == "" {
		requestID, _ := ctx.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and pod are required", errors.LayerHandler, requestIDStr))
		return
	}

	if err := c.svc.StreamPodLogs(ctx, clusterID, namespace, podName); err != nil {
		// Error already written to response
		return
	}
}
