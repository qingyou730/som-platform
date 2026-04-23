package routes

import (
	"net/http"

	"som-platform/services"

	"github.com/gin-gonic/gin"
	jwt "github.com/appleboy/gin-jwt/v2"
)

// WebSocketHandlerWrapper wraps the WebSocket handler for Gin
type WebSocketHandlerWrapper struct {
	handler *services.WebSocketHandler
}

// NewWebSocketHandlerWrapper creates a new wrapper
func NewWebSocketHandlerWrapper(handler *services.WebSocketHandler) *WebSocketHandlerWrapper {
	return &WebSocketHandlerWrapper{handler: handler}
}

// Handle handles the WebSocket connection
func (w *WebSocketHandlerWrapper) Handle(wrt http.ResponseWriter, r *http.Request, executionID string) {
	w.handler.HandleExecutionStream(wrt, r, executionID)
}

// RegisterWebSocketRoutes registers WebSocket routes
func RegisterWebSocketRoutes(r *gin.Engine, wsHandler *services.WebSocketHandler, jwtMW *jwt.GinJWTMiddleware) {
	// WebSocket endpoint for execution streaming
	// WebSocket doesn't use standard Gin routing, so we need custom handling
	r.GET("/ws/execution/:executionId", func(c *gin.Context) {
		// Extract execution ID
		executionID := c.Param("executionId")
		if executionID == "" {
			c.JSON(400, gin.H{"error": "executionId is required"})
			return
		}

		// For now, we skip JWT auth for WebSocket (handled at connection time)
		// In production, you would validate the JWT token from query param or header
		wsWrapper := NewWebSocketHandlerWrapper(wsHandler)
		wsWrapper.Handle(c.Writer, c.Request, executionID)
	})
}
