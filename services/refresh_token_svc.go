package services

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/redis/go-redis/v9"
)

// RefreshTokenService manages refresh tokens with Redis storage
// D-07: Redis key format: refresh_token:{userId}:{sessionId}
// D-08: httpOnly cookie with Secure + SameSite=Strict (set by controller, not here)
type RefreshTokenService struct {
	rdb         *redis.Client
	tokenExpiry time.Duration
}

func NewRefreshTokenService(rdb *redis.Client) *RefreshTokenService {
	return &RefreshTokenService{
		rdb:         rdb,
		tokenExpiry: 7 * 24 * time.Hour, // 7 days (D-09: supports revocation)
	}
}

type RefreshTokenClaims struct {
	UserID    uint
	SessionID string
}

// Generate creates a new refresh token and stores it in Redis
// Returns: cookieValue (userId_sessionId_token for parsing), token (UUID stored in Redis)
// D-07: Cookie value is userId_sessionId_token (all info needed for refresh)
func (s *RefreshTokenService) Generate(ctx context.Context, userID uint) (cookieValue string, token string, sessionID string, err error) {
	sessionID = uuid.New().String()
	token = uuid.New().String() // Secret stored in Redis

	// Cookie value: userId_sessionId_token (parseable during refresh)
	cookieValue = fmt.Sprintf("%d_%s_%s", userID, sessionID, token)

	key := s.key(userID, sessionID)
	err = s.rdb.Set(ctx, key, token, s.tokenExpiry).Err()
	return cookieValue, token, sessionID, err
}

// Validate checks if a refresh token is valid for the given user and session
func (s *RefreshTokenService) Validate(ctx context.Context, userID uint, sessionID, token string) bool {
	key := s.key(userID, sessionID)
	stored, err := s.rdb.Get(ctx, key).Result()
	return err == nil && stored == token
}

// Revoke deletes a specific session's refresh token (D-09: supports revocation)
func (s *RefreshTokenService) Revoke(ctx context.Context, userID uint, sessionID string) error {
	key := s.key(userID, sessionID)
	return s.rdb.Del(ctx, key).Err()
}

// RevokeAllForUser deletes all refresh tokens for a user (SESSION-03: admin force logout)
func (s *RefreshTokenService) RevokeAllForUser(ctx context.Context, userID uint) error {
	pattern := fmt.Sprintf("refresh_token:%d:*", userID)
	iter := s.rdb.Scan(ctx, 0, pattern, 0).Iterator()
	for iter.Next(ctx) {
		s.rdb.Del(ctx, iter.Val())
	}
	return iter.Err()
}

func (s *RefreshTokenService) key(userID uint, sessionID string) string {
	return fmt.Sprintf("refresh_token:%d:%s", userID, sessionID)
}
