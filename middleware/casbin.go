package middleware

import (
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func CasbinMiddleware(casbinSvc *services.CasbinService) gin.HandlerFunc {
	return func(c *gin.Context) {
		claims := jwt.ExtractClaims(c)
		role, ok := claims["role"].(string)
		requestID, _ := c.Get("request_id")
		requestIDStr, _ := requestID.(string)
		if !ok || role == "" {
			response.Error(c, 403, errors.New("ERR_NO_ROLE", "no role assigned", errors.LayerHandler, requestIDStr))
			c.Abort()
			return
		}
		obj := c.Request.URL.Path
		act := c.Request.Method
		allow, _ := casbinSvc.Enforce(role, obj, act)
		if !allow {
			response.Error(c, 403, errors.New("ERR_PERMISSION_DENIED", "permission denied", errors.LayerHandler, requestIDStr))
			c.Abort()
			return
		}
		c.Next()
	}
}
