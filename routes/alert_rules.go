package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterAlertRuleRoutes registers all alert rule routes
func RegisterAlertRuleRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, ctrl *controllers.AlertRuleController) {
	// Register routes with JWT protection
	alertRules := rg.Group("/alert-rules")
	alertRules.Use(jwtMW.MiddlewareFunc())
	{
		alertRules.GET("", ctrl.List)
		alertRules.GET("/:id", ctrl.Get)
		alertRules.POST("", ctrl.Create)
		alertRules.PUT("/:id", ctrl.Update)
		alertRules.DELETE("/:id", ctrl.Delete)
		alertRules.GET("/validate", ctrl.ValidatePromQL)
	}
}
