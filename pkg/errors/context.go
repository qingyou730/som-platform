package errors

import (
	"context"

	"github.com/gin-gonic/gin"
)

// RequestIDKey is an opaque context key for storing and retrieving request IDs.
// Using an empty struct type ensures no collisions with other context values.
type RequestIDKey struct{}

// GetRequestIDFromContext extracts the request ID from a standard context.Context.
// Returns an empty string if the request ID is not present.
func GetRequestIDFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	val := ctx.Value(RequestIDKey{})
	if val == nil {
		return ""
	}
	if s, ok := val.(string); ok {
		return s
	}
	return ""
}

// GetRequestIDFromGin extracts the request ID from a Gin context.
// This retrieves the request ID that was set by middleware via c.Set("request_id", id).
// Returns an empty string if the request ID is not present.
func GetRequestIDFromGin(c *gin.Context) string {
	if c == nil {
		return ""
	}
	val, exists := c.Get("request_id")
	if !exists {
		return ""
	}
	if s, ok := val.(string); ok {
		return s
	}
	return ""
}
