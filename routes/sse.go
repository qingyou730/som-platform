package routes

import (
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterSSERoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware) {
	rg.GET("/sse/metrics", jwtMW.MiddlewareFunc(), services.HandleSSE)
}
