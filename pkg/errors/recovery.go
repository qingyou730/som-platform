package errors

import (
	"net/http"
	"runtime/debug"

	"som-platform/pkg/logger"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
)

// PanicRecoveryHandler returns a Gin middleware that recovers from panics
// and returns a structured Chinese error response.
// This is independent from middleware/recovery.go per D-14 for modularity.
func PanicRecoveryHandler() gin.HandlerFunc {
	return func(c *gin.Context) {
		defer func() {
			if err := recover(); err != nil {
				// Extract request ID if available
				requestID, _ := c.Get("request_id")
				reqIDStr, _ := requestID.(string)

				// Log the panic with stack trace
				logger.L().Error("panic recovered",
					zap.Any("error", err),
					zap.String("path", c.Request.URL.Path),
					zap.String("method", c.Request.Method),
					zap.String("request_id", reqIDStr),
					zap.String("stack", string(debug.Stack())),
				)

				// Build DomainError and call c.JSON directly to avoid import cycle
				// (pkg/response imports pkg/errors, so pkg/errors cannot import pkg/response)
				domainErr := New("ERR_PANIC", "服务器内部错误，请稍后重试", LayerHandler, reqIDStr)

				// Return structured error JSON
				// Do NOT call c.Abort() to let middleware chain continue cleanly
				c.JSON(http.StatusInternalServerError, gin.H{
					"code":       http.StatusInternalServerError,
					"message":    domainErr.Message,
					"data":       nil,
					"requestId":  reqIDStr,
				})
			}
		}()
		c.Next()
	}
}
