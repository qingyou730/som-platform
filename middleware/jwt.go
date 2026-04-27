package middleware

import (
	"time"

	"som-platform/config"
	"som-platform/models"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func AuthMiddleware(cfg config.JWTConfig, db *gorm.DB) (*jwt.GinJWTMiddleware, error) {
	return jwt.New(&jwt.GinJWTMiddleware{
		Realm:       "som-platform",
		Key:         []byte(cfg.Secret),
		Timeout:     time.Minute * time.Duration(cfg.Timeout),
		MaxRefresh:  time.Hour * time.Duration(cfg.MaxRefresh),
		IdentityKey: "userId",
		PayloadFunc: func(data interface{}) jwt.MapClaims {
			if v, ok := data.(*models.User); ok {
				roleName := ""
				if v.Role.ID > 0 {
					roleName = v.Role.Name
				}
				return jwt.MapClaims{
					"userId": v.ID,
					"role":   roleName,
				}
			}
			return jwt.MapClaims{}
		},
		IdentityHandler: func(c *gin.Context) interface{} {
			claims := jwt.ExtractClaims(c)
			return uint(claims["userId"].(float64))
		},
		Unauthorized: func(c *gin.Context, code int, message string) {
			c.JSON(code, gin.H{"code": code, "message": message, "data": nil})
		},
		TokenLookup:   "header: Authorization, query: token",
		TokenHeadName: "Bearer",
	})
}
