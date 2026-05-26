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
		workflows.GET("/:id/canvas", ctrl.GetCanvas)
		workflows.PUT("/:id/canvas", ctrl.SaveCanvas)
		// Workflow execution routes
		workflows.POST("/:id/execute", execCtrl.StartExecution)
		workflows.GET("/:id/executions", execCtrl.ListExecutions)
		// Node historical logs
		workflows.GET("/nodes/:nodeId/historical-logs", execCtrl.GetNodeHistoricalLogs)
	}

	// Workflow execution routes (separate from generic /executions)
	workflowExecutions := rg.Group("/workflow-executions")
	workflowExecutions.Use(jwtMW.MiddlewareFunc())
	{
		workflowExecutions.GET("/:id", execCtrl.GetExecution)
		workflowExecutions.GET("/:id/nodes", execCtrl.GetNodeExecutions)
		workflowExecutions.GET("/:id/all-logs", execCtrl.GetExecutionLogs)
		workflowExecutions.GET("/:id/nodes/:nodeId/logs", execCtrl.GetNodeExecutionLogs)
		workflowExecutions.GET("/:id/logs", execCtrl.StreamLogs)
	}

	// Single node execution route
	workflowNodes := rg.Group("/workflow-nodes")
	workflowNodes.Use(jwtMW.MiddlewareFunc())
	{
		workflowNodes.POST("/:nodeId/execute", execCtrl.ExecuteNode)
	}
}
