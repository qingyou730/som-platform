package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterAssetRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware) {
	ctrl := controllers.NewAssetController(db)

	assets := rg.Group("/assets")
	assets.Use(jwtMW.MiddlewareFunc())
	{
		// Servers
		assets.GET("/servers", ctrl.ListServers)
		assets.POST("/servers", ctrl.CreateServer)
		assets.GET("/servers/:id", ctrl.GetServer)
		assets.PUT("/servers/:id", ctrl.UpdateServer)
		assets.DELETE("/servers/:id", ctrl.DeleteServer)

		// Services
		assets.GET("/services", ctrl.ListServices)
		assets.POST("/services", ctrl.CreateService)
		assets.PUT("/services/:id", ctrl.UpdateService)
		assets.DELETE("/services/:id", ctrl.DeleteService)

		// Tags
		assets.GET("/tags", ctrl.ListTags)
		assets.POST("/tags", ctrl.CreateTag)
		assets.DELETE("/tags/:id", ctrl.DeleteTag)
	}
}
