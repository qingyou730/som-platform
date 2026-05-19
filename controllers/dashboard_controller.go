package controllers

import (
	"net/http"
	"strings"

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

// GetOnlineUsersList handles GET /api/dashboard/online-users-list
func (c *DashboardController) GetOnlineUsersList(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetOnlineUsersList(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_ONLINE_USERS", "Failed to get online users list", errors.LayerHandler, requestIDStr))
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

// GetActiveRolesList handles GET /api/dashboard/active-roles-list
func (c *DashboardController) GetActiveRolesList(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetActiveRolesList(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_ACTIVE_ROLES", "Failed to get active roles list", errors.LayerHandler, requestIDStr))
		return
	}

	response.Success(ctx, result)
}

// GetExecutionsList handles GET /api/dashboard/executions-list
func (c *DashboardController) GetExecutionsList(ctx *gin.Context) {
	requestID, _ := ctx.Get("request_id")
	requestIDStr, _ := requestID.(string)

	result, err := c.svc.GetExecutionsList(ctx.Request.Context())
	if err != nil {
		response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_DASHBOARD_EXEC_STATS", "Failed to get executions list", errors.LayerHandler, requestIDStr))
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
		// Check if no Prometheus env is configured
		if strings.Contains(err.Error(), "ERR_NO_PROMETHEUS_ENV") {
			response.Error(ctx, http.StatusOK, errors.New("ERR_NO_PROMETHEUS_ENV", "暂无环境", errors.LayerHandler, requestIDStr))
			return
		}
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
