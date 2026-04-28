package routes

import (
	"som-platform/controllers"
	"som-platform/middleware"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
)

func RegisterUserRoutes(rg *gin.RouterGroup, ctrl *controllers.UserController, jwtMW *jwt.GinJWTMiddleware, casbinSvc *services.CasbinService) {
	users := rg.Group("/users")
	users.Use(jwtMW.MiddlewareFunc())
	users.Use(middleware.CasbinMiddleware(casbinSvc))
	{
		users.GET("", ctrl.List)                                     // D-14: Now supports ?status= filter
		users.GET("/:id", ctrl.GetByID)
		users.PUT("/:id", ctrl.Update)
		users.DELETE("/:id", ctrl.Delete)
		users.POST("/assign-role", ctrl.AssignRole) // D-15: Now uses AssignRoleWithCacheInvalidation
	}

	// Pending users routes - admin only (D-12)
	pendingUsers := rg.Group("/pending-users")
	pendingUsers.Use(jwtMW.MiddlewareFunc())
	pendingUsers.Use(func(c *gin.Context) {
		claims := jwt.ExtractClaims(c)
		role, _ := claims["role"].(string)
		if role != "admin" {
			c.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
			return
		}
		c.Next()
	})
	{
		pendingUsers.GET("", ctrl.GetPendingUsers)           // USER-02
		pendingUsers.POST("/:id/approve", ctrl.ApproveUser) // USER-03
		pendingUsers.POST("/:id/reject", ctrl.RejectUser)    // USER-03
	}
}
