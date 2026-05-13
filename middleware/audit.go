package middleware

import (
	"bytes"
	"io"
	"net/http"
	"time"

	"som-platform/models"
	"som-platform/pkg/logger"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

func AuditLog(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		if c.Request.Method == http.MethodGet {
			c.Next()
			return
		}

		start := time.Now()

		var bodyBytes []byte
		if c.Request.Body != nil {
			bodyBytes, _ = io.ReadAll(c.Request.Body)
			c.Request.Body = io.NopCloser(bytes.NewBuffer(bodyBytes))
		}

		c.Next()

		go func() {
			userId, _ := c.Get("userId")
			var uid uint
			if id, ok := userId.(uint); ok {
				uid = id
			}
			body := string(bodyBytes)
			if len(body) > 4096 {
				body = body[:4096]
			}
			auditLog := models.AuditLog{
				UserID:      uid,
				Action:      c.Request.Method,
				Target:      c.Request.URL.Path,
				RequestBody: body,
				Status:      c.Writer.Status(),
				Duration:    time.Since(start).Milliseconds(),
				CreatedAt:   time.Now(),
			}
			if err := db.Create(&auditLog).Error; err != nil {
				// Get request ID from context if available
				var requestID string
				if rid, exists := c.Get("request_id"); exists {
					requestID, _ = rid.(string)
				}
				logger.L().Error("audit log: failed to write",
					zap.String("request_id", requestID),
					zap.String("path", c.Request.URL.Path),
					zap.Error(err),
				)
			}
		}()
	}
}
