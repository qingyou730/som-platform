package routes

import (
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterExecutionRoutes(rg *gin.RouterGroup, execCtrl *controllers.ExecutionController, jwtMW *jwt.GinJWTMiddleware, casbinSvc *services.CasbinService) {
	executions := rg.Group("/executions")
	executions.Use(jwtMW.MiddlewareFunc())
	{
		// All authenticated users can view executions (PERM-02)
		executions.GET("", execCtrl.ListExecutions)
		executions.GET("/:executionId", execCtrl.GetExecution)

		// Only admins can submit/cancel executions (PERM-01)
		// Use middleware to check admin role
		executions.POST("", requireAdmin(execCtrl.SubmitExecution, casbinSvc))
		executions.DELETE("/:executionId", requireAdmin(execCtrl.CancelExecution, casbinSvc))
	}
}

// requireAdmin is a helper that checks admin role before calling the handler
func requireAdmin(handler gin.HandlerFunc, casbinSvc *services.CasbinService) gin.HandlerFunc {
	return func(ctx *gin.Context) {
		// Get user role from JWT claims
		claims := jwt.ExtractClaims(ctx)

		role := "viewer" // default role
		if r, ok := claims["role"].(string); ok {
			role = r
		}

		// Check if admin
		if role != "admin" {
			ctx.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
			return
		}

		// Direct call instead of ctx.Next() to ensure response is properly sent
		handler(ctx)
	}
}
