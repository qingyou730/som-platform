package response

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/gin-gonic/gin"

	"som-platform/pkg/errors"
)

// SuccessResponseMiddleware injects requestId into successful JSON responses
// Uses ResponseWriter wrapper that ONLY buffers during c.Next()
func SuccessResponseMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Replace ResponseWriter with capture wrapper BEFORE c.Next()
		capturer := &responseCapture{
			ResponseWriter: c.Writer,
			body:           bytes.NewBuffer(nil),
			written:        false,
		}
		c.Writer = capturer

		c.Next()

		// Process responses and write final body ONCE
		if c.Writer.Status() >= 200 && c.Writer.Status() < 300 {
			requestID, _ := c.Get("request_id")
			requestIDStr, _ := requestID.(string)
			if requestIDStr != "" {
				capturer.WriteToBody(requestIDStr)
			} else {
				capturer.FlushBody()
			}
		} else {
			// Error responses also need to write body
			capturer.FlushBody()
		}
	}
}

// responseCapture wraps gin.ResponseWriter to capture and modify response body
type responseCapture struct {
	gin.ResponseWriter
	body    *bytes.Buffer
	written bool // track if final body has been written to original writer
}

// Write only writes to buffer during c.Next(), NOT write-through to original
// This prevents duplicate responses to clients
// Bypasses buffering for SSE (text/event-stream) to allow real-time streaming
func (w *responseCapture) Write(b []byte) (int, error) {
	if w.ResponseWriter.Header().Get("Content-Type") == "text/event-stream" {
		return w.ResponseWriter.Write(b)
	}
	w.body.Write(b)
	return len(b), nil
}

// WriteToBody writes the final body with requestId injected to the original ResponseWriter exactly ONCE
func (w *responseCapture) WriteToBody(requestID string) {
	if w.written {
		return
	}
	w.written = true

	if w.body.Len() > 0 {
		var resp map[string]interface{}
		if err := json.Unmarshal(w.body.Bytes(), &resp); err == nil {
			resp["requestId"] = requestID
			newBody, _ := json.Marshal(resp)
			w.ResponseWriter.Header().Set("Content-Type", "application/json")
			w.ResponseWriter.Header().Set("Content-Length", fmt.Sprintf("%d", len(newBody)))
			w.ResponseWriter.Write(newBody)
		}
	}
}

// FlushBody writes the buffered body to the original ResponseWriter (for error responses)
func (w *responseCapture) FlushBody() {
	if w.written {
		return
	}
	w.written = true

	if w.body.Len() > 0 {
		w.ResponseWriter.Header().Set("Content-Type", "application/json")
		w.ResponseWriter.Header().Set("Content-Length", fmt.Sprintf("%d", w.body.Len()))
		w.ResponseWriter.Write(w.body.Bytes())
	}
}

func Success(c *gin.Context, data interface{}) {
	// requestId will be injected by SuccessResponseMiddleware after c.Next()
	// Using empty string as placeholder; middleware will replace with actual value
	c.JSON(http.StatusOK, gin.H{
		"code":       0,
		"message":    "success",
		"data":       data,
		"requestId":  "",
	})
}

func Error(c *gin.Context, httpCode int, domainErr *errors.DomainError) {
	requestID, _ := c.Get("request_id")
	requestIDStr, _ := requestID.(string)
	c.JSON(httpCode, gin.H{
		"code":       httpCode,
		"message":    domainErr.Message, // use DomainError.Message (Chinese)
		"data":       nil,
		"requestId":  requestIDStr,
	})
}
