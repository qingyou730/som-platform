package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterMenuRoutes(rg *gin.RouterGroup, ctrl *controllers.MenuController, jwtMW *jwt.GinJWTMiddleware) {
	menus := rg.Group("/menus")
	menus.Use(jwtMW.MiddlewareFunc())
	{
		menus.GET("", ctrl.GetMenus)
		menus.POST("", ctrl.Create)
		menus.PUT("/:id", ctrl.Update)
		menus.DELETE("/:id", ctrl.Delete)
	}
}
