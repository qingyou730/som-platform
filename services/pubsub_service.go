package services

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/redis/go-redis/v9"
)

// OutputMessage represents a message sent via pub/sub
type OutputMessage struct {
	Type     string `json:"type"`    // "output", "status", "error", "complete"
	HostID   uint   `json:"hostId,omitempty"`
	HostName string `json:"hostName,omitempty"`
	Data     string `json:"data"`
}

// PubSubService handles Redis pub/sub for execution output streaming
type PubSubService struct {
	redis *redis.Client
}

// NewPubSubService creates a new PubSubService
func NewPubSubService(redisClient *redis.Client) *PubSubService {
	return &PubSubService{redis: redisClient}
}

// PublishOutput publishes an output message to the execution channel
func (s *PubSubService) PublishOutput(ctx context.Context, executionID string, msg *OutputMessage) error {
	channel := fmt.Sprintf("execution:%s:output", executionID)

	data, err := json.Marshal(msg)
	if err != nil {
		return fmt.Errorf("failed to marshal output message: %w", err)
	}

	return s.redis.Publish(ctx, channel, data).Err()
}

// Subscribe subscribes to an execution output channel
func (s *PubSubService) Subscribe(ctx context.Context, executionID string) *redis.PubSub {
	channel := fmt.Sprintf("execution:%s:output", executionID)
	return s.redis.Subscribe(ctx, channel)
}
