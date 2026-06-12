package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterDiscoveryRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware) {
	ctrl := controllers.NewDiscoveryController(db)
	d := rg.Group("/cmdb/discovery")
	d.Use(jwtMW.MiddlewareFunc())
	{
		d.GET("/sources", ctrl.ListSources)
		d.POST("/sources", ctrl.CreateSource)
		d.PUT("/sources/:id", ctrl.UpdateSource)
		d.DELETE("/sources/:id", ctrl.DeleteSource)
		d.POST("/sources/:id/sync", ctrl.SyncSource)
		d.GET("/history", ctrl.ListHistory)
	}
}
