package routes

import (
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterMonitoringRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, db *gorm.DB) {
	var ctrl *controllers.MonitoringController
	if db != nil {
		svc := services.NewPrometheusConfigService(db)
		ctrl = controllers.NewMonitoringController(svc)
	} else {
		ctrl = controllers.NewMonitoringController(nil)
	}

	monitoring := rg.Group("/monitoring")
	monitoring.Use(jwtMW.MiddlewareFunc())
	{
		monitoring.GET("/metrics/summary", ctrl.GetMetricsSummary)
		monitoring.GET("/query", ctrl.QueryPrometheus)
		monitoring.GET("/instances", ctrl.GetInstances)
	}
}
