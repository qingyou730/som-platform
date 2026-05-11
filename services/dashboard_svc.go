package services

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"som-platform/pkg/monitoring"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

// ExecutionStats represents execution statistics for the dashboard
type ExecutionStats struct {
	Total       int64   `json:"total"`
	SuccessRate float64 `json:"successRate"`
}

// DashboardService provides dashboard metric methods with Redis caching
type DashboardService struct {
	db    *gorm.DB
	redis *redis.Client
}

// NewDashboardService creates a new DashboardService
func NewDashboardService(db *gorm.DB, redisClient *redis.Client) *DashboardService {
	return &DashboardService{
		db:    db,
		redis: redisClient,
	}
}

// GetOnlineUsers returns the count of users active in the last 10 minutes
// Cache key: dashboard:online_users, TTL: 30 seconds
func (s *DashboardService) GetOnlineUsers(ctx context.Context) (int64, error) {
	cacheKey := "dashboard:online_users"
	ttl := 30 * time.Second

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Int64()
		if err == nil {
			return cached, nil
		}
	}

	// Cache miss - query Redis sorted set
	now := time.Now().Unix()
	minScore := fmt.Sprintf("%d", now-600) // 10 minutes ago
	maxScore := fmt.Sprintf("%d", now)

	var count int64
	if s.redis != nil {
		var err error
		count, err = s.redis.ZCount(ctx, "users:online", minScore, maxScore).Result()
		if err != nil {
			return 0, fmt.Errorf("failed to count online users: %w", err)
		}

		// Store in cache
		s.redis.Set(ctx, cacheKey, count, ttl)
	} else {
		count = 0
	}

	return count, nil
}

// GetActiveRoles returns the count of distinct roles with today's non-GET audit log entries
// Cache key: dashboard:active_roles, TTL: 5 minutes
func (s *DashboardService) GetActiveRoles(ctx context.Context) (int64, error) {
	cacheKey := "dashboard:active_roles"
	ttl := 5 * time.Minute

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Int64()
		if err == nil {
			return cached, nil
		}
	}

	// Cache miss - run raw SQL query
	var count int64
	err := s.db.Raw(`
		SELECT COUNT(DISTINCT users.role_id)
		FROM audit_logs
		JOIN users ON audit_logs.user_id = users.id
		WHERE DATE(audit_logs.created_at) = CURDATE()
		AND audit_logs.action != 'GET'
	`).Scan(&count).Error
	if err != nil {
		return 0, fmt.Errorf("failed to count active roles: %w", err)
	}

	// Store in cache
	if s.redis != nil {
		s.redis.Set(ctx, cacheKey, count, ttl)
	}

	return count, nil
}

// GetMonitoringNodes returns the count of Prometheus node-exporter targets
// Cache key: dashboard:monitoring_nodes, TTL: 5 minutes
func (s *DashboardService) GetMonitoringNodes(ctx context.Context) (int64, error) {
	cacheKey := "dashboard:monitoring_nodes"
	ttl := 5 * time.Minute

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Int64()
		if err == nil {
			return cached, nil
		}
	}

	// Cache miss - call Prometheus API
	client := monitoring.NewPrometheusClient("prod")
	instances, err := client.GetInstances(ctx)
	if err != nil {
		return 0, fmt.Errorf("failed to get monitoring nodes: %w", err)
	}

	count := int64(len(instances))

	// Store in cache
	if s.redis != nil {
		s.redis.Set(ctx, cacheKey, count, ttl)
	}

	return count, nil
}

// GetExecutionStats returns today's execution count and success rate
// Cache key: dashboard:exec_stats, TTL: 60 seconds
func (s *DashboardService) GetExecutionStats(ctx context.Context) (*ExecutionStats, error) {
	cacheKey := "dashboard:exec_stats"
	ttl := 60 * time.Second

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Result()
		if err == nil && cached != "" {
			var stats ExecutionStats
			if json.Unmarshal([]byte(cached), &stats) == nil {
				return &stats, nil
			}
		}
	}

	// Cache miss - query database
	today := time.Now().Format("2006-01-02")

	var total int64
	err := s.db.Raw(`
		SELECT COUNT(*) FROM executions
		WHERE DATE(created_at) = ?
		AND status IN ('success', 'failed', 'partial', 'cancelled')
	`, today).Scan(&total).Error
	if err != nil {
		return nil, fmt.Errorf("failed to count total executions: %w", err)
	}

	var successCount int64
	err = s.db.Raw(`
		SELECT COUNT(*) FROM executions
		WHERE DATE(created_at) = ?
		AND status = 'success'
	`, today).Scan(&successCount).Error
	if err != nil {
		return nil, fmt.Errorf("failed to count successful executions: %w", err)
	}

	var successRate float64
	if total > 0 {
		successRate = float64(successCount) / float64(total) * 100
	}

	stats := &ExecutionStats{
		Total:       total,
		SuccessRate: successRate,
	}

	// Store in cache as JSON
	if s.redis != nil {
		if data, err := json.Marshal(stats); err == nil {
			s.redis.Set(ctx, cacheKey, string(data), ttl)
		}
	}

	return stats, nil
}
