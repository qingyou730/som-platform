package response

import (
	"github.com/gin-gonic/gin"
)

// PartialError represents a non-blocking error for a specific field/data source
type PartialError struct {
	Field   string `json:"field"`   // Which data source failed (e.g., "nodes", "namespaces")
	Code    string `json:"code"`    // Error code (e.g., "ERR_K8S_TIMEOUT")
	Message string `json:"message"` // Chinese error message for display
}

// PartialSuccess sends a 200 OK response with partial data and warnings
// Use when some data loaded successfully but other sources failed or timed out
// The 'degraded' field indicates partial data state
func PartialSuccess(c *gin.Context, data interface{}, warnings []PartialError) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	c.JSON(200, gin.H{
		"code":      0,
		"message":   "部分数据加载成功，部分数据可能不完整",
		"data":      data,
		"warnings":  warnings,
		"degraded":  true,
		"requestId": requestIDStr,
	})
}

// PartialSuccessWithTotal sends 200 OK with pagination info included
func PartialSuccessWithTotal(c *gin.Context, data interface{}, total int64, warnings []PartialError) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)

	c.JSON(200, gin.H{
		"code":      0,
		"message":   "部分数据加载成功，部分数据可能不完整",
		"data": gin.H{
			"items": data,
			"total": total,
		},
		"warnings":  warnings,
		"degraded":  true,
		"requestId": requestIDStr,
	})
}
