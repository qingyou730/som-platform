package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func RegisterHostRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, hostCtrl *controllers.HostController) {
	hosts := rg.Group("/hosts")
	hosts.Use(jwtMW.MiddlewareFunc())
	{
		hosts.GET("", hostCtrl.ListHosts)
		hosts.GET("/:id", hostCtrl.GetHost)
		hosts.POST("", hostCtrl.CreateHost)
		hosts.PUT("/:id", hostCtrl.UpdateHost)
		hosts.DELETE("/:id", hostCtrl.DeleteHost)
		hosts.POST("/:id/test", hostCtrl.TestHostConnection)
		hosts.POST("/batch-test", hostCtrl.BatchTestHosts)
	}
}