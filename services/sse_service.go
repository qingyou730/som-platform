package services

import (
	"encoding/json"
	"fmt"
	"io"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type SSEClient struct {
	ID     string
	UserID uint
	Chan   chan []byte
}

type SSEService struct {
	clients    map[string]*SSEClient
	register   chan *SSEClient
	unregister chan string
	broadcast  chan []byte
	mu         sync.RWMutex
}

var sseService *SSEService

func InitSSEService() *SSEService {
	if sseService == nil {
		sseService = &SSEService{
			clients:    make(map[string]*SSEClient),
			register:   make(chan *SSEClient),
			unregister: make(chan string),
			broadcast:  make(chan []byte, 100),
		}
		go sseService.run()
	}
	return sseService
}

func (s *SSEService) run() {
	for {
		select {
		case client := <-s.register:
			s.mu.Lock()
			s.clients[client.ID] = client
			s.mu.Unlock()

		case clientID := <-s.unregister:
			s.mu.Lock()
			if client, ok := s.clients[clientID]; ok {
				delete(s.clients, clientID)
				close(client.Chan)
			}
			s.mu.Unlock()

		case message := <-s.broadcast:
			s.mu.RLock()
			for _, client := range s.clients {
				select {
				case client.Chan <- message:
				default:
					close(client.Chan)
					delete(s.clients, client.ID)
				}
			}
			s.mu.RUnlock()
		}
	}
}

func (s *SSEService) SendAlert(alert interface{}) {
	data, _ := json.Marshal(alert)
	message := fmt.Sprintf("event: alert\ndata: %s\n\n", data)
	s.broadcast <- []byte(message)
}

func (s *SSEService) BroadcastMetricUpdate(metrics interface{}) {
	data, _ := json.Marshal(metrics)
	message := fmt.Sprintf("event: metrics\ndata: %s\n\n", data)
	s.broadcast <- []byte(message)
}

func (s *SSEService) RegisterClient(client *SSEClient) {
	s.register <- client
}

func (s *SSEService) SendCMDMEvent(evt interface{}) {
	data, _ := json.Marshal(evt)
	message := fmt.Sprintf("event: cmdb\ndata: %s\n\n", data)
	s.broadcast <- []byte(message)
}

func (s *SSEService) UnregisterClient(clientID string) {
	s.unregister <- clientID
}

// HandleSSE handles the SSE HTTP endpoint
func HandleSSE(c *gin.Context) {
	userID, _ := c.Get("userId")
	userIDUint, _ := userID.(uint)

	client := &SSEClient{
		ID:     uuid.New().String(),
		UserID: userIDUint,
		Chan:   make(chan []byte, 100),
	}

	InitSSEService().RegisterClient(client)

	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("Access-Control-Allow-Origin", "*")

	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	c.Stream(func(w io.Writer) bool {
		select {
		case msg := <-client.Chan:
			w.Write(msg)
			return true

		case <-ticker.C:
			w.Write([]byte("event: ping\ndata: {}\n\n"))
			return true

		case <-c.Request.Context().Done():
			InitSSEService().UnregisterClient(client.ID)
			return false
		}
	})
}
