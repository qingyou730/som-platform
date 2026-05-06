package routes

import (
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// RegisterPrometheusConfigRoutes registers Prometheus configuration CRUD routes
// Base path: /api/v1/monitoring/configs
func RegisterPrometheusConfigRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, db *gorm.DB) {
	svc := services.NewPrometheusConfigService(db)
	ctrl := controllers.NewPrometheusConfigController(svc)

	configs := rg.Group("/monitoring/configs")
	configs.Use(jwtMW.MiddlewareFunc())
	{
		configs.GET("", ctrl.List)           // List all configs
		configs.GET("/:id", ctrl.Get)        // Get config by ID
		configs.POST("", ctrl.Create)        // Create new config
		configs.PUT("/:id", ctrl.Update)     // Update config
		configs.DELETE("/:id", ctrl.Delete)   // Delete config
	}
}
