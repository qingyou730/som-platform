package routes

import (
	"som-platform/config"
	"som-platform/controllers"
	"som-platform/middleware"
	"som-platform/pkg/response"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"som-platform/pkg/logger"
	"som-platform/pkg/crypto"
)

func Setup(db *gorm.DB, casbinSvc *services.CasbinService, jwtMiddleware *jwt.GinJWTMiddleware, cfg *config.Config) *gin.Engine {
	r := gin.New()

	// Global middleware
	r.Use(middleware.Recovery())
	r.Use(middleware.CorsMiddleware())
	if db != nil {
		r.Use(middleware.AuditLog(db))
	}

	// Health check endpoints for K8s probes
	r.GET("/health/live", func(c *gin.Context) {
		response.Success(c, gin.H{"status": "ok"})
	})

	r.GET("/health/ready", func(c *gin.Context) {
		if db != nil {
			sqlDB, err := db.DB()
			if err == nil && sqlDB.Ping() == nil {
				response.Success(c, gin.H{"status": "ok"})
				return
			}
		}
		response.Error(c, 503, "service unavailable")
	})

	// API v1
	v1 := r.Group("/api/v1")

	// Initialize services (only if DB available)
	if db != nil {
		authSvc := services.NewAuthService(db, &services.LocalProvider{DB: db})
		userSvc := services.NewUserService(db)

		var menuSvc *services.MenuService
		if casbinSvc != nil {
			menuSvc = services.NewMenuService(db, casbinSvc)
		}

		// Initialize controllers
		authCtrl := controllers.NewAuthController(authSvc, jwtMiddleware, db)
		userCtrl := controllers.NewUserController(userSvc)

		// Register routes
		RegisterAuthRoutes(v1, authCtrl, jwtMiddleware)
		RegisterUserRoutes(v1, userCtrl, jwtMiddleware, casbinSvc)

		if menuSvc != nil {
			menuCtrl := controllers.NewMenuController(menuSvc)
			RegisterMenuRoutes(v1, menuCtrl, jwtMiddleware)
		}

		// Monitoring, Alerts, Assets, SSE routes
		RegisterMonitoringRoutes(v1, jwtMiddleware)
		RegisterAlertRoutes(v1, db, jwtMiddleware)
		RegisterAssetRoutes(v1, db, jwtMiddleware)
		RegisterSSERoutes(v1, jwtMiddleware)

		// SSH credential, host, and script services and controllers
		credSvc := services.NewCredentialService(db, cfg.Security.AESKey)
		hostSvc := services.NewHostService(db, credSvc, cfg.SSH.MaxConcurrency)
		scriptSvc := services.NewScriptService(db)

		credCtrl := controllers.NewCredentialController(credSvc)
		hostCtrl := controllers.NewHostController(hostSvc)
		scriptCtrl := controllers.NewScriptController(scriptSvc)

		RegisterCredentialRoutes(v1, db, jwtMiddleware, credCtrl)
		RegisterHostRoutes(v1, db, jwtMiddleware, hostCtrl)
		RegisterScriptRoutes(v1, db, jwtMiddleware, scriptCtrl)
	} else {
		logger.L().Warn("database unavailable, skipping API route registration")
	}

	return r
}
