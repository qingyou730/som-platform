package routes

import (
	"som-platform/controllers"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

// RegisterAnnouncementRoutes registers announcement API routes
// D-10: API endpoints for announcement CRUD + active query + read marking
// D-12: Admin endpoints protected by Casbin middleware and admin role check
func RegisterAnnouncementRoutes(rg *gin.RouterGroup, ctrl *controllers.AnnouncementController, jwtMW *jwt.GinJWTMiddleware) {
	// Admin routes - require admin role
	admin := rg.Group("/announcements")
	admin.Use(jwtMW.MiddlewareFunc())
	admin.Use(func(c *gin.Context) {
		claims := jwt.ExtractClaims(c)
		role, _ := claims["role"].(string)
		if role != "admin" {
			c.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
			return
		}
		c.Next()
	})
	{
		admin.GET("", ctrl.List)              // List all announcements (paginated)
		admin.GET("/:id", ctrl.GetByID)      // Get announcement by ID
		admin.POST("", ctrl.Create)           // Create announcement
		admin.PUT("/:id", ctrl.Update)        // Update announcement
		admin.DELETE("/:id", ctrl.Delete)     // Soft delete announcement
	}

	// User routes - any authenticated user
	// GET /active - get active announcements for current user (D-14: filtered by time, expiration, read status)
	rg.GET("/announcements/active", jwtMW.MiddlewareFunc(), ctrl.GetActive)

	// POST /:id/read - mark announcement as read (D-15: called when user closes banner)
	// REVIEW FIX (HIGH): MarkAsRead is idempotent in service layer (ON DUPLICATE KEY UPDATE)
	rg.POST("/announcements/:id/read", jwtMW.MiddlewareFunc(), ctrl.MarkAsRead)
}
