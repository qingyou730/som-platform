package middleware

import (
	"context"
	"fmt"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

// OnlineTracker middleware updates the Redis sorted set "users:online" with the
// current timestamp on every authenticated request. Uses a fire-and-forget
// goroutine to avoid blocking the response.
func OnlineTracker(redisClient *redis.Client) gin.HandlerFunc {
	return func(c *gin.Context) {
		// First, run the actual handler
		c.Next()

		// After handler completes, spawn a goroutine to update online status
		// Use context.Background() as specified - the Redis operation should not
		// be tied to the request's context lifecycle
		go func() {
			if redisClient == nil {
				return
			}

			userId, _ := c.Get("userId")
			var uid uint
			if id, ok := userId.(uint); ok {
				uid = id
			} else {
				return
			}

			ctx := context.Background()
			now := time.Now().Unix()
			err := redisClient.ZAdd(ctx, "users:online", redis.Z{
				Score:  float64(now),
				Member: fmt.Sprintf("%d", uid),
			})
			if err != nil {
				// Log error but don't fail - this is fire-and-forget
				// TODO: integrate with logger if available
			}
		}()
	}
}
