package middleware

import (
	"runtime/debug"

	"som-platform/pkg/logger"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

func Recovery() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				logger.L().Error("panic recovered",
					zap.Any("error", err),
					zap.String("path", c.Request.URL.Path),
					zap.String("method", c.Request.Method),
					zap.String("stack", string(debug.Stack())),
				)
				response.Error(c, 500, "internal server error")
				c.Abort()
			}
		}()
		c.Next()
	}
}
