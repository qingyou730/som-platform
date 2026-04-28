package routes

import (
	"som-platform/controllers"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterAuthRoutes(rg *gin.RouterGroup, ctrl *controllers.AuthController, jwtMiddleware *jwt.GinJWTMiddleware) {
	auth := rg.Group("/auth")
	{
		auth.POST("/register", ctrl.Register)
		auth.POST("/login", ctrl.Login)
		auth.POST("/refresh-token", ctrl.RefreshToken)
		auth.POST("/refresh", jwtMiddleware.MiddlewareFunc(), ctrl.Refresh)
		auth.POST("/logout", jwtMiddleware.MiddlewareFunc(), ctrl.Logout)
		auth.POST("/reset-password", ctrl.ResetPassword)
		auth.GET("/me", jwtMiddleware.MiddlewareFunc(), ctrl.GetCurrentUser)
	}
}
