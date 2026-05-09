package routes

import (
	"som-platform/controllers"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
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

// RegisterPrometheusConfigRoutesWithMiddleware registers Prometheus configuration routes
// with a custom middleware (used when database is unavailable)
func RegisterPrometheusConfigRoutesWithMiddleware(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, middleware gin.HandlerFunc) {
	// If JWT middleware is provided, use it; otherwise just use the provided middleware
	configs := rg.Group("/monitoring/configs")
	if jwtMW != nil {
		configs.Use(jwtMW.MiddlewareFunc())
	}
	configs.Use(middleware)
	{
		// These handlers will return 503 error since db is nil
		configs.GET("", dbUnavailableHandler())
		configs.GET("/:id", dbUnavailableHandler())
		configs.POST("", dbUnavailableHandler())
		configs.PUT("/:id", dbUnavailableHandler())
		configs.DELETE("/:id", dbUnavailableHandler())
	}
}

func dbUnavailableHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		requestID, _ := c.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(c, 503, errors.New("ERR_DB_UNAVAILABLE", "database unavailable", errors.LayerHandler, requestIDStr))
		c.Abort()
	}
}
