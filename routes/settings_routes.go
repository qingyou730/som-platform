package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterSettingsRoutes registers all settings-related routes
func RegisterSettingsRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, ctrl *controllers.SettingsController) {
	// Settings management routes (JWT protected)
	settings := rg.Group("/settings")
	settings.Use(jwtMW.MiddlewareFunc())
	{
		settings.GET("", ctrl.ListSettings)
		settings.GET("/wecom", ctrl.GetWeComConfig)
		settings.PUT("/wecom", ctrl.UpdateWeComConfig)
	}
}
