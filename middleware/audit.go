package middleware

import (
	"bytes"
	"io"
	"net/http"
	"time"

	"som-platform/models"

	"github.com/gin-gonic/gin"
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
			log := models.AuditLog{
				UserID:      uid,
				Action:      c.Request.Method,
				Target:      c.Request.URL.Path,
				RequestBody: body,
				Status:      c.Writer.Status(),
				Duration:    time.Since(start).Milliseconds(),
				CreatedAt:   time.Now(),
			}
			db.Create(&log)
		}()
	}
}
