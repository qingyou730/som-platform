package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterAlertRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware) {
	ctrl := controllers.NewAlertController(db)

	alerts := rg.Group("/alerts")
	{
		alerts.POST("/webhook", ctrl.ReceiveWebhook)
		alerts.Use(jwtMW.MiddlewareFunc())
		alerts.GET("", ctrl.ListAlerts)
		alerts.GET("/:id", ctrl.GetAlert)
		alerts.PUT("/:id/status", ctrl.UpdateAlertStatus)
	}
}
