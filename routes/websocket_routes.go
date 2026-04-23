package routes

import (
	"log"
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

		// Validate JWT token from query parameter (?token=xxx)
		token := c.Query("token")
		if token == "" {
			// Try Authorization header as Bearer token
			authHeader := c.GetHeader("Authorization")
			if len(authHeader) > 7 && authHeader[:7] == "Bearer " {
				token = authHeader[7:]
			}
		}

		if token == "" {
			c.JSON(401, gin.H{"error": "JWT token required"})
			return
		}

		// Parse and validate the JWT token using the middleware's ParseToken
		_, err := jwtMW.ParseToken(c)
		if err != nil {
			c.JSON(401, gin.H{"error": "Invalid JWT token: " + err.Error()})
			return
		}

		// Extract claims for audit logging
		claims := jwt.ExtractClaims(c)
		log.Printf("WebSocket connection authenticated for user: %v", claims["userId"])

		wsWrapper := NewWebSocketHandlerWrapper(wsHandler)
		wsWrapper.Handle(c.Writer, c.Request, executionID)
	})
}
