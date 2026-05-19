package services

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"som-platform/pkg/monitoring"

	"github.com/redis/go-redis/v9"
	"github.com/spf13/viper"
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

// OnlineUser represents an online user with details
type OnlineUser struct {
	ID        uint   `json:"id"`
	Username  string `json:"username"`
	Email     string `json:"email"`
	RoleName  string `json:"roleName"`
	LastSeen  int64  `json:"lastSeen"`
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

// GetOnlineUsersList returns a list of users active in the last 10 minutes with details
// Cache key: dashboard:online_users_list, TTL: 30 seconds
func (s *DashboardService) GetOnlineUsersList(ctx context.Context) ([]OnlineUser, error) {
	cacheKey := "dashboard:online_users_list"
	ttl := 30 * time.Second

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Result()
		if err == nil && cached != "" {
			var users []OnlineUser
			if json.Unmarshal([]byte(cached), &users) == nil {
				return users, nil
			}
		}
	}

	// Cache miss - query Redis sorted set
	now := time.Now().Unix()
	minScore := fmt.Sprintf("%d", now-600) // 10 minutes ago
	maxScore := fmt.Sprintf("%d", now)

	var userIDs []uint
	if s.redis != nil {
		// Get user IDs from sorted set with scores (timestamps)
		results, err := s.redis.ZRangeByScoreWithScores(ctx, "users:online", &redis.ZRangeBy{
			Min: minScore,
			Max: maxScore,
		}).Result()
		if err != nil {
			return nil, fmt.Errorf("failed to get online users: %w", err)
		}

		for _, z := range results {
			if userID, ok := z.Member.(uint); ok {
				userIDs = append(userIDs, userID)
			} else if userIDStr, ok := z.Member.(string); ok {
				var uid uint
				fmt.Sscanf(userIDStr, "%d", &uid)
				userIDs = append(userIDs, uid)
			}
		}
	}

	if len(userIDs) == 0 {
		return []OnlineUser{}, nil
	}

	// Query user details from database
	var users []OnlineUser
	err := s.db.Table("users").
		Select("users.id, users.username, users.email, COALESCE(roles.name, '') as role_name").
		Joins("LEFT JOIN roles ON users.role_id = roles.id").
		Where("users.id IN ?", userIDs).
		Find(&users).Error
	if err != nil {
		return nil, fmt.Errorf("failed to get user details: %w", err)
	}

	// Build a map for score lookup
	scoreMap := make(map[uint]int64)
	if s.redis != nil {
		results, _ := s.redis.ZRangeByScoreWithScores(ctx, "users:online", &redis.ZRangeBy{
			Min: minScore,
			Max: maxScore,
		}).Result()
		for _, z := range results {
			var uid uint
			if userID, ok := z.Member.(uint); ok {
				uid = userID
			} else if userIDStr, ok := z.Member.(string); ok {
				fmt.Sscanf(userIDStr, "%d", &uid)
			}
			scoreMap[uid] = int64(z.Score)
		}
	}

	// Set last seen timestamps
	for i := range users {
		if ts, ok := scoreMap[users[i].ID]; ok {
			users[i].LastSeen = ts
		}
	}

	// Cache the result
	if s.redis != nil {
		if data, err := json.Marshal(users); err == nil {
			s.redis.Set(ctx, cacheKey, string(data), ttl)
		}
	}

	return users, nil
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

// ActiveRole represents a role with activity in the audit logs
type ActiveRole struct {
	RoleID    uint   `json:"roleId"`
	RoleName  string `json:"roleName"`
	ActionCount int64 `json:"actionCount"`
}

// GetActiveRolesList returns list of roles with today's non-GET audit log entries
func (s *DashboardService) GetActiveRolesList(ctx context.Context) ([]ActiveRole, error) {
	cacheKey := "dashboard:active_roles_list"
	ttl := 5 * time.Minute

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Result()
		if err == nil && cached != "" {
			var roles []ActiveRole
			if json.Unmarshal([]byte(cached), &roles) == nil {
				return roles, nil
			}
		}
	}

	// Cache miss - run raw SQL query
	var roles []ActiveRole
	err := s.db.Raw(`
		SELECT users.role_id, COALESCE(roles.name, 'Unknown') as role_name, COUNT(*) as action_count
		FROM audit_logs
		JOIN users ON audit_logs.user_id = users.id
		LEFT JOIN roles ON users.role_id = roles.id
		WHERE DATE(audit_logs.created_at) = CURDATE()
		AND audit_logs.action != 'GET'
		GROUP BY users.role_id, roles.name
		ORDER BY action_count DESC
	`).Scan(&roles).Error
	if err != nil {
		return nil, fmt.Errorf("failed to get active roles list: %w", err)
	}

	// Cache the result
	if s.redis != nil {
		if data, err := json.Marshal(roles); err == nil {
			s.redis.Set(ctx, cacheKey, string(data), ttl)
		}
	}

	return roles, nil
}

// ExecutionRecord represents a single execution record
type ExecutionRecord struct {
	ID          uint      `json:"id"`
	ScriptName  string    `json:"scriptName"`
	Status      string    `json:"status"`
	TriggeredBy string    `json:"triggeredBy"`
	StartedAt   time.Time `json:"startedAt"`
	Duration   int64     `json:"duration"`
}

// GetExecutionsList returns today's execution records
func (s *DashboardService) GetExecutionsList(ctx context.Context) ([]ExecutionRecord, error) {
	cacheKey := "dashboard:executions_list"
	ttl := 60 * time.Second

	// Check Redis cache first
	if s.redis != nil {
		cached, err := s.redis.Get(ctx, cacheKey).Result()
		if err == nil && cached != "" {
			var records []ExecutionRecord
			if json.Unmarshal([]byte(cached), &records) == nil {
				return records, nil
			}
		}
	}

	// Cache miss - query database
	today := time.Now().Format("2006-01-02")

	var records []ExecutionRecord
	err := s.db.Raw(`
		SELECT e.id, COALESCE(s.name, e.script_name) as script_name, e.status,
			   COALESCE(u.username, 'System') as triggered_by, e.created_at as started_at,
			   COALESCE(TIMESTAMPDIFF(SECOND, e.created_at, e.finished_at), 0) as duration
		FROM executions e
		LEFT JOIN scripts s ON e.script_id = s.id
		LEFT JOIN users u ON e.user_id = u.id
		WHERE DATE(e.created_at) = ?
		AND e.status IN ('success', 'failed', 'partial', 'cancelled')
		ORDER BY e.created_at DESC
		LIMIT 100
	`, today).Scan(&records).Error
	if err != nil {
		return nil, fmt.Errorf("failed to get executions list: %w", err)
	}

	// Cache the result
	if s.redis != nil {
		if data, err := json.Marshal(records); err == nil {
			s.redis.Set(ctx, cacheKey, string(data), ttl)
		}
	}

	return records, nil
}

// ErrNoPrometheusEnv indicates no Prometheus environment is configured
var ErrNoPrometheusEnv = fmt.Errorf("ERR_NO_PROMETHEUS_ENV:暂无环境")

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

	// Find configured Prometheus environments from config
	envs := viper.GetStringMap("prometheus")
	if len(envs) == 0 {
		return 0, ErrNoPrometheusEnv
	}

	// Try each configured environment (dev -> staging -> prod order)
	envOrder := []string{"dev", "staging", "prod"}
	var lastErr error

	for _, env := range envOrder {
		if cfg, ok := envs[env].(map[string]interface{}); ok {
			if url, ok := cfg["url"].(string); ok && url != "" {
				// This env has a configured URL, try to use it
				client := monitoring.NewPrometheusClient(env)
				instances, err := client.GetInstances(ctx)
				if err != nil {
					lastErr = err
					continue // Try next env
				}
				count := int64(len(instances))

				// Store in cache
				if s.redis != nil {
					s.redis.Set(ctx, cacheKey, count, ttl)
				}
				return count, nil
			}
		}
	}

	// No configured env succeeded
	if lastErr != nil {
		return 0, fmt.Errorf("failed to get monitoring nodes: %w", lastErr)
	}
	return 0, ErrNoPrometheusEnv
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
