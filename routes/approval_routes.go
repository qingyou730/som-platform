package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterApprovalRoutes registers all approval-related routes
func RegisterApprovalRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, ctrl *controllers.ApprovalController) {
	// Approval management routes (JWT protected)
	approvals := rg.Group("/approvals")
	approvals.Use(jwtMW.MiddlewareFunc())
	{
		approvals.GET("", ctrl.List)
		approvals.GET("/:id", ctrl.Get)
		approvals.POST("/:id/approve", ctrl.Approve)
		approvals.POST("/:id/reject", ctrl.Reject)
	}

	// WeChat Work webhook callback (no JWT - public endpoint for WeChat callbacks)
	webhooks := rg.Group("/webhooks/workweixin")
	{
		webhooks.Any("/approval", ctrl.WeComCallback)
	}
}
