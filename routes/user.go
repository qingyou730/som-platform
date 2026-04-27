package routes

import (
	"som-platform/controllers"
	"som-platform/middleware"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterUserRoutes(rg *gin.RouterGroup, ctrl *controllers.UserController, jwtMW *jwt.GinJWTMiddleware, casbinSvc *services.CasbinService) {
	users := rg.Group("/users")
	users.Use(jwtMW.MiddlewareFunc())
	users.Use(middleware.CasbinMiddleware(casbinSvc))
	{
		users.GET("", ctrl.List)
		users.GET("/:id", ctrl.GetByID)
		users.PUT("/:id", ctrl.Update)
		users.DELETE("/:id", ctrl.Delete)
		users.POST("/assign-role", ctrl.AssignRole)
	}
}
