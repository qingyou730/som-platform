package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterWorkflowRoutes registers all workflow routes
func RegisterWorkflowRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, ctrl *controllers.WorkflowController, execCtrl *controllers.WorkflowExecutionController) {
	workflows := rg.Group("/workflows")
	workflows.Use(jwtMW.MiddlewareFunc())
	{
		workflows.GET("", ctrl.List)
		workflows.GET("/:id", ctrl.Get)
		workflows.POST("", ctrl.Create)
		workflows.PUT("/:id", ctrl.Update)
		workflows.DELETE("/:id", ctrl.Delete)
		workflows.GET("/check-name/:name", ctrl.CheckName)
		workflows.PUT("/:id/canvas", ctrl.SaveCanvas)
		// Workflow execution routes
		workflows.POST("/:id/execute", execCtrl.StartExecution)
		workflows.GET("/:id/executions", execCtrl.ListExecutions)
	}

	// Execution routes (nested under /executions for clarity)
	executions := rg.Group("/executions")
	executions.Use(jwtMW.MiddlewareFunc())
	{
		executions.GET("/:id", execCtrl.GetExecution)
		executions.GET("/:id/logs", execCtrl.StreamLogs)
	}
}
