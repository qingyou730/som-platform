package controllers

import (
	stderrors "errors"
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/errors"
	"som-platform/pkg/kube"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
	"k8s.io/client-go/kubernetes"
)

// K8sController handles K8s cluster HTTP requests
type K8sController struct {
	svc *services.ClusterService
}

// NewK8sController creates a new K8sController
func NewK8sController(svc *services.ClusterService) *K8sController {
	return &K8sController{svc: svc}
}

// CreateClusterRequest is the request body for creating a cluster
type CreateClusterRequest struct {
	Name       string   `json:"name" binding:"required,min=1,max=64"`
	Labels     []string `json:"labels"`
	Kubeconfig string   `json:"kubeconfig" binding:"required"`
}

// UpdateClusterRequest is the request body for updating a cluster
type UpdateClusterRequest struct {
	Name   string   `json:"name"`
	Labels []string `json:"labels"`
}

// ListClusters handles GET /api/v1/clusters
func (c *K8sController) ListClusters(ctx *gin.Context) {
	page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))

	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 100 {
		pageSize = 20
	}

	// Get userID from JWT context for permission filtering
	userID, exists := ctx.Get("userId")
	if !exists {
		response.Error(ctx, http.StatusUnauthorized, "User not authenticated")
		return
	}

	clusters, total, err := c.svc.ListClustersWithAuth(userID.(uint), page, pageSize)
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to list clusters")
		return
	}

	// Convert to response format (excludes Kubeconfig per SEC-01)
	items := make([]models.K8sClusterResponse, len(clusters))
	for i, cluster := range clusters {
		items[i] = cluster.ToResponse()
	}

	response.Success(ctx, gin.H{
		"items":    items,
		"total":    total,
		"page":     page,
		"pageSize": pageSize,
	})
}

// GetCluster handles GET /api/v1/clusters/:id
func (c *K8sController) GetCluster(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid cluster ID")
		return
	}

	cluster, err := c.svc.GetCluster(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusNotFound, "Cluster not found")
		return
	}

	response.Success(ctx, cluster.ToResponse())
}

// CreateCluster handles POST /api/v1/clusters
func (c *K8sController) CreateCluster(ctx *gin.Context) {
	var req CreateClusterRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "请求参数无效")
		return
	}

	// Get userID from JWT context
	userID, exists := ctx.Get("userId")
	if !exists {
		response.Error(ctx, http.StatusUnauthorized, "User not authenticated")
		return
	}

	cluster, err := c.svc.CreateCluster(req.Name, req.Kubeconfig, req.Labels, userID.(uint))
	if err != nil {
		var domainErr *errors.DomainError
		if stderrors.As(err, &domainErr) {
			response.Error(ctx, http.StatusInternalServerError, domainErr.Message)
		} else {
			response.Error(ctx, http.StatusInternalServerError, "系统内部错误，请稍后重试")
		}
		return
	}

	response.Success(ctx, cluster.ToResponse())
}

// UpdateCluster handles PUT /api/v1/clusters/:id
func (c *K8sController) UpdateCluster(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid cluster ID")
		return
	}

	var req UpdateClusterRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid request")
		return
	}

	// Build updates map
	updates := make(map[string]interface{})
	if req.Name != "" {
		updates["name"] = req.Name
	}
	if req.Labels != nil {
		updates["labels"] = req.Labels
	}

	if err := c.svc.UpdateCluster(uint(id), updates); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to update cluster")
		return
	}

	response.Success(ctx, nil)
}

// DeleteCluster handles DELETE /api/v1/clusters/:id
func (c *K8sController) DeleteCluster(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid cluster ID")
		return
	}

	if err := c.svc.DeleteCluster(uint(id)); err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to delete cluster")
		return
	}

	response.Success(ctx, nil)
}

// TestConnectivity handles POST /api/v1/clusters/:id/test
func (c *K8sController) TestConnectivity(ctx *gin.Context) {
	id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
	if err != nil {
		response.Error(ctx, http.StatusBadRequest, "Invalid cluster ID")
		return
	}

	health, err := c.svc.TestConnectivity(uint(id))
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to test connectivity")
		return
	}

	response.Success(ctx, health)
}

// TestKubeconfigRequest is the request body for testing a kubeconfig before saving
type TestKubeconfigRequest struct {
	Kubeconfig string `json:"kubeconfig" binding:"required"`
}

// TestKubeconfig handles POST /api/v1/clusters/test-kubeconfig
// Tests connectivity for a new kubeconfig before saving (no auth required)
func (c *K8sController) TestKubeconfig(ctx *gin.Context) {
	var req TestKubeconfigRequest
	if err := ctx.ShouldBindJSON(&req); err != nil {
		response.Error(ctx, http.StatusBadRequest, "请求参数无效")
		return
	}

	// Build REST config from kubeconfig bytes
	restConfig, err := kube.BuildRESTConfig([]byte(req.Kubeconfig))
	if err != nil {
		response.Success(ctx, gin.H{
			"status":  "offline",
			"error":   "Invalid kubeconfig format: " + err.Error(),
			"server":  "",
		})
		return
	}

	// Create clientset and test connection
	clientset, err := kubernetes.NewForConfig(restConfig)
	if err != nil {
		response.Success(ctx, gin.H{
			"status":  "offline",
			"error":   "Failed to create client: " + err.Error(),
			"server":  restConfig.Host,
		})
		return
	}

	// Try to get server version
	serverVersion, err := clientset.Discovery().ServerVersion()
	if err != nil {
		response.Success(ctx, gin.H{
			"status":  "offline",
			"error":   "Failed to connect: " + err.Error(),
			"server":  restConfig.Host,
		})
		return
	}

	response.Success(ctx, gin.H{
		"status":  "online",
		"error":   "",
		"server":  restConfig.Host,
		"version": serverVersion.String(),
	})
}
