package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterMonitoringRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware) {
	ctrl := controllers.NewMonitoringController()

	monitoring := rg.Group("/monitoring")
	monitoring.Use(jwtMW.MiddlewareFunc())
	{
		monitoring.GET("/metrics/summary", ctrl.GetMetricsSummary)
		monitoring.GET("/query", ctrl.QueryPrometheus)
	}
}
