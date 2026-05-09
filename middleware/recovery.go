package middleware

import (
	"net/http"
	"runtime/debug"

	"som-platform/pkg/errors"
	"som-platform/pkg/logger"
	"som-platform/pkg/response"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

func Recovery() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				requestID, _ := c.Get("request_id")
				reqIDStr, _ := requestID.(string)

				logger.L().Error("panic recovered",
					zap.Any("error", err),
					zap.String("path", c.Request.URL.Path),
					zap.String("method", c.Request.Method),
					zap.String("request_id", reqIDStr),
					zap.String("stack", string(debug.Stack())),
				)

				domainErr := errors.New("ERR_PANIC", "服务器内部错误，请稍后重试", errors.LayerHandler, reqIDStr)
				response.Error(c, http.StatusInternalServerError, domainErr)
				c.Abort()
			}
		}()
		c.Next()
	}
}
