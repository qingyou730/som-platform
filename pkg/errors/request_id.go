package errors

import (
	"context"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// RequestIDMiddleware generates or propagates a unique X-Request-ID header
// for each HTTP request. It stores the request ID in both the Gin context
// and the standard context for propagation to service layers.
//
// The middleware:
// 1. Checks for an incoming X-Request-ID header (for upstream tracing)
// 2. Generates a new UUID if none provided
// 3. Sets it in the Gin context via c.Set("request_id", id)
// 4. Adds it to the response header X-Request-ID
// 5. Creates a new context with the request ID and attaches it to c.Request
func RequestIDMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Check for incoming X-Request-ID header (upstream tracing)
		requestID := c.GetHeader("X-Request-ID")
		if requestID == "" {
			// Generate new UUID if none provided
			requestID = uuid.New().String()
		}

		// Store in Gin context for handler access
		c.Set("request_id", requestID)

		// Add to response header
		c.Header("X-Request-ID", requestID)

		// Create new context with request ID for propagation to service layer
		ctx := context.WithValue(c.Request.Context(), RequestIDKey{}, requestID)
		c.Request = c.Request.WithContext(ctx)

		// Process request
		c.Next()
	}
}
