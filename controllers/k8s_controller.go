package controllers

import (
	"net/http"
	"strconv"

	"som-platform/models"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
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

	clusters, total, err := c.svc.ListClusters(page, pageSize)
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
		response.Error(ctx, http.StatusBadRequest, "Invalid request: "+err.Error())
		return
	}

	// Get userID from JWT context
	userID, exists := ctx.Get("userID")
	if !exists {
		response.Error(ctx, http.StatusUnauthorized, "User not authenticated")
		return
	}

	cluster, err := c.svc.CreateCluster(req.Name, req.Kubeconfig, req.Labels, userID.(uint))
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, "Failed to create cluster: "+err.Error())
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
