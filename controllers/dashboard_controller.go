package controllers

import (
	"net/http"

	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	"github.com/gin-gonic/gin"
)

type DashboardController struct {
	svc *services.DashboardService
}

// NewDashboardController creates a new DashboardController
func NewDashboardController(svc *services.DashboardService) *DashboardController {
	return &DashboardController{svc: svc}
}

// GetOnlineUsers handles GET /api/dashboard/online-users
func (c *DashboardController) GetOnlineUsers(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetOnlineUsers(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_ONLINE_USERS", "Failed to get online users", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}

// GetActiveRoles handles GET /api/dashboard/active-roles
func (c *DashboardController) GetActiveRoles(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetActiveRoles(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_ACTIVE_ROLES", "Failed to get active roles", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}

// GetMonitoringNodes handles GET /api/dashboard/monitoring-nodes
func (c *DashboardController) GetMonitoringNodes(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetMonitoringNodes(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_MONITORING_NODES", "Failed to get monitoring nodes", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}

// GetExecutionStats handles GET /api/dashboard/execution-stats
func (c *DashboardController) GetExecutionStats(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetExecutionStats(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_EXECUTION_STATS", "Failed to get execution stats", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}
