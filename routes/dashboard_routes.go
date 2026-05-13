package routes

import (
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

// RegisterDashboardRoutes registers the dashboard API routes
func RegisterDashboardRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, db *gorm.DB, rdb *redis.Client) {
	// Handle nil db gracefully - service will work but queries will fail
	svc := services.NewDashboardService(db, rdb)
	ctrl := controllers.NewDashboardController(svc)

	dashboard := rg.Group("/dashboard")
	dashboard.Use(jwtMW.MiddlewareFunc())
	{
		dashboard.GET("/online-users", ctrl.GetOnlineUsers)
		dashboard.GET("/online-users-list", ctrl.GetOnlineUsersList)
		dashboard.GET("/active-roles", ctrl.GetActiveRoles)
		dashboard.GET("/active-roles-list", ctrl.GetActiveRolesList)
		dashboard.GET("/monitoring-nodes", ctrl.GetMonitoringNodes)
		dashboard.GET("/execution-stats", ctrl.GetExecutionStats)
		dashboard.GET("/executions-list", ctrl.GetExecutionsList)
	}
}
