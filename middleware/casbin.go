package middleware

import (
	"som-platform/pkg/response"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func CasbinMiddleware(casbinSvc *services.CasbinService) gin.HandlerFunc {
	return func(c *gin.Context) {
		claims := jwt.ExtractClaims(c)
		role, ok := claims["role"].(string)
		if !ok || role == "" {
			response.Error(c, 403, "no role assigned")
			c.Abort()
			return
		}
		obj := c.Request.URL.Path
		act := c.Request.Method
		allow, _ := casbinSvc.Enforce(role, obj, act)
		if !allow {
			response.Error(c, 403, "permission denied")
			c.Abort()
			return
		}
		c.Next()
	}
}
