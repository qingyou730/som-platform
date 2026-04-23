package services

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

// WebSocketHandler handles WebSocket connections for execution streaming
type WebSocketHandler struct {
	pubsubSvc *PubSubService
}

// NewWebSocketHandler creates a new WebSocketHandler
func NewWebSocketHandler(pubsubSvc *PubSubService) *WebSocketHandler {
	return &WebSocketHandler{pubsubSvc: pubsubSvc}
}

// HandleExecutionStream handles WebSocket connection for execution output streaming
// GET /ws/execution/:executionId
func (h *WebSocketHandler) HandleExecutionStream(w http.ResponseWriter, r *http.Request, executionID string) {
	// Accept WebSocket connection
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		log.Printf("WebSocket accept error: %v", err)
		return
	}
	defer conn.Close(websocket.StatusNormalClosure, "")

	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()

	// Subscribe to Redis pub/sub channel
	pubsub := h.pubsubSvc.Subscribe(ctx, executionID)
	defer pubsub.Close()

	ch := pubsub.Channel()

	// Ping/pong heartbeat goroutine (30 second interval)
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				pingCtx, pingCancel := context.WithTimeout(context.Background(), time.Second)
				err := conn.Ping(pingCtx)
				pingCancel()
				if err != nil {
					log.Printf("WebSocket ping failed: %v", err)
					cancel()
					return
				}
			}
		}
	}()

	// Read loop for client messages (e.g., cancel signal)
	go func() {
		for {
			_, msg, err := conn.Read(ctx)
			if err != nil {
				cancel()
				return
			}
			// Handle client message if needed (future: cancel signal)
			log.Printf("WebSocket client message for execution %s: %s", executionID, string(msg))
		}
	}()

	// Forward Redis messages to WebSocket
	for {
		select {
		case <-ctx.Done():
			return
		case msg := <-ch:
			// msg.Payload is the JSON bytes from PublishOutput
			var outputMsg OutputMessage
			if err := json.Unmarshal([]byte(msg.Payload), &outputMsg); err != nil {
				log.Printf("Failed to unmarshal output message: %v", err)
				continue
			}

			// Send to WebSocket as text message
			writeCtx, writeCancel := context.WithTimeout(ctx, 5*time.Second)
			err := wsjson.Write(writeCtx, conn, outputMsg)
			writeCancel()
			if err != nil {
				log.Printf("WebSocket write error: %v", err)
				return
			}

			// If complete message received, close connection gracefully
			if outputMsg.Type == "complete" {
				time.Sleep(100 * time.Millisecond) // Give client time to receive
				conn.Close(websocket.StatusNormalClosure, "")
				return
			}
		}
	}
}
