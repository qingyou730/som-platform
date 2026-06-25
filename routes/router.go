package routes

import (
	"som-platform/config"
	"som-platform/controllers"
	"som-platform/middleware"
	"som-platform/pkg/errors"
	"som-platform/pkg/response"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"github.com/sony/sonyflake"
	"gorm.io/gorm"
	"strconv"

	"som-platform/pkg/logger"
)

func Setup(db *gorm.DB, casbinSvc *services.CasbinService, jwtMiddleware *jwt.GinJWTMiddleware, cfg *config.Config) *gin.Engine {
	r := gin.New()

	// Error infrastructure middleware (registered first for full request coverage)
	r.Use(errors.PanicRecoveryHandler())
	r.Use(errors.RequestIDMiddleware())

	// Success response middleware: inject requestId into all successful JSON responses
	r.Use(response.SuccessResponseMiddleware())

	// Global middleware
	r.Use(middleware.Recovery())
	r.Use(middleware.CorsMiddleware())
	if db != nil {
		r.Use(middleware.AuditLog(db))
		// OnlineTracker middleware (requires Redis for online user tracking)
		if cfg.Redis.Host != "" {
			rdb := redis.NewClient(&redis.Options{
				Addr:     cfg.Redis.Host + ":" + strconv.Itoa(cfg.Redis.Port),
				Password: cfg.Redis.Password,
				DB:       cfg.Redis.DB,
			})
			r.Use(middleware.OnlineTracker(rdb))
		}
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
		requestID, _ := c.Get("request_id")
		requestIDStr, _ := requestID.(string)
		response.Error(c, 503, errors.New("ERR_HEALTH", "service unavailable", errors.LayerHandler, requestIDStr))
	})

	// API v1
	v1 := r.Group("/api/v1")

	// Initialize services (only if DB available)
	if db != nil {
		authSvc := services.NewAuthService(db, &services.LocalProvider{DB: db})
		userSvc := services.NewUserService(db, casbinSvc)

		var menuSvc *services.MenuService
		if casbinSvc != nil {
			menuSvc = services.NewMenuService(db, casbinSvc)
		}

		// Initialize RefreshTokenService if Redis is available
		var refreshTokenSvc *services.RefreshTokenService
		var refreshTokenCfg config.RefreshTokenConfig
		if cfg.Redis.Host != "" {
			rdb := redis.NewClient(&redis.Options{
				Addr:     cfg.Redis.Host + ":" + strconv.Itoa(cfg.Redis.Port),
				Password: cfg.Redis.Password,
				DB:       cfg.Redis.DB,
			})
			refreshTokenSvc = services.NewRefreshTokenService(rdb)
			refreshTokenCfg = cfg.RefreshToken
		}

		// Announcement service and controller (Phase 13)
		announcementSvc := services.NewAnnouncementService(db)
		announcementCtrl := controllers.NewAnnouncementController(announcementSvc)

		// Initialize controllers
		authCtrl := controllers.NewAuthController(authSvc, jwtMiddleware, db, refreshTokenSvc, refreshTokenCfg)
		userCtrl := controllers.NewUserController(userSvc)
		adminCtrl := controllers.NewAdminController(refreshTokenSvc)

		// Register routes
		RegisterAuthRoutes(v1, authCtrl, jwtMiddleware)
		RegisterUserRoutes(v1, userCtrl, jwtMiddleware, casbinSvc)
		RegisterAnnouncementRoutes(v1, announcementCtrl, jwtMiddleware)

		// Admin routes - require admin role
		admin := v1.Group("/admin")
		admin.Use(jwtMiddleware.MiddlewareFunc()) // First: validate JWT
		admin.Use(func(c *gin.Context) {
			claims := jwt.ExtractClaims(c)
			role, _ := claims["role"].(string)
			if role != "admin" {
				c.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
				return
			}
			c.Next()
		})
		admin.DELETE("/users/:userId/sessions", adminCtrl.ForceLogout)

		if menuSvc != nil {
			menuCtrl := controllers.NewMenuController(menuSvc)
			RegisterMenuRoutes(v1, menuCtrl, jwtMiddleware)
		}

		// Monitoring, Alerts, CMDB, SSE routes
		RegisterMonitoringRoutes(v1, jwtMiddleware, db)
		RegisterPrometheusConfigRoutes(v1, jwtMiddleware, db)
		RegisterAlertRoutes(v1, db, jwtMiddleware)
		RegisterCMDBRoutes(v1, db, jwtMiddleware)      // Phase 1a: CMDB
		RegisterDiscoveryRoutes(v1, db, jwtMiddleware) // Phase 2: Auto-discovery
		RegisterSSERoutes(v1, jwtMiddleware)

		// SSH credential, host, and script services and controllers
		credSvc := services.NewCredentialService(db, cfg.Security.AESKey)
		hostSvc := services.NewHostService(db, credSvc, cfg.SSH.MaxConcurrency)
		scriptSvc := services.NewScriptService(db)
		sshExecutor := services.NewSSHExecutor(credSvc)

		credCtrl := controllers.NewCredentialController(credSvc)
		hostCtrl := controllers.NewHostController(hostSvc)
		scriptCtrl := controllers.NewScriptController(scriptSvc)

		RegisterCredentialRoutes(v1, db, jwtMiddleware, credCtrl)
		RegisterHostRoutes(v1, db, jwtMiddleware, hostCtrl)
		RegisterScriptRoutes(v1, db, jwtMiddleware, scriptCtrl)

		// K8s cluster services and controllers
		clusterRegistry := services.NewClusterRegistry(db, cfg.Security.AESKey)
		clusterSvc := services.NewClusterService(db, cfg.Security.AESKey, clusterRegistry, casbinSvc)
		k8sCtrl := controllers.NewK8sController(clusterSvc)

		RegisterK8sRoutes(v1, db, jwtMiddleware, k8sCtrl)

		// Alert rule service and controller (Phase 29)
		alertRuleSvc := services.NewAlertRuleService(db, clusterRegistry)
		alertRuleCtrl := controllers.NewAlertRuleController(alertRuleSvc)
		RegisterAlertRuleRoutes(v1, jwtMiddleware, alertRuleCtrl)

		// Workflow service and controller (Phase 32)
		workflowSvc := services.NewWorkflowService(db)
		workflowCtrl := controllers.NewWorkflowController(workflowSvc)

		// Approval service (Phase 35)
		approvalSvc := services.NewApprovalService(db, cfg.WeCom.WebhookURL, cfg.WeCom.PlatformURL)

		// Workflow execution service and controller (Phase 33) - initialized inside Redis block where snowflake node is available

		// Dashboard routes (Phase 28) - requires Redis for online user tracking
		if cfg.Redis.Host != "" {
			rdb := redis.NewClient(&redis.Options{
				Addr:     cfg.Redis.Host + ":" + strconv.Itoa(cfg.Redis.Port),
				Password: cfg.Redis.Password,
				DB:       cfg.Redis.DB,
			})
			RegisterDashboardRoutes(v1, jwtMiddleware, db, rdb)
		}

		// Workload service and controller (Phase 8)
		workloadSvc := services.NewWorkloadService(clusterRegistry)
		workloadCtrl := controllers.NewWorkloadController(workloadSvc)
		RegisterWorkloadRoutes(v1, workloadCtrl, jwtMiddleware)

		// HPA service and controller (Phase 9)
		hpaSvc := services.NewHPAService(clusterRegistry)
		hpaCtrl := controllers.NewHPAController(hpaSvc)
		RegisterHPARoutes(v1, hpaCtrl, jwtMiddleware)

		// GitOps delivery routes
		RegisterDeliveryRoutes(v1, jwtMiddleware, db, cfg.Delivery.GitLab, cfg.Delivery.ArgoCD, cfg.Security.AESKey)

		// Execution service and controller (requires Redis)
		var execSvc *services.ExecutionService
		var execCtrl *controllers.ExecutionController
		var wsHandler *services.WebSocketHandler
		var workflowExecCtrl *controllers.WorkflowExecutionController
		var approvalCtrl *controllers.ApprovalController
		if cfg.Redis.Host != "" {
			// Initialize Redis client
			rdb := redis.NewClient(&redis.Options{
				Addr:     cfg.Redis.Host + ":" + strconv.Itoa(cfg.Redis.Port),
				Password: cfg.Redis.Password,
				DB:       cfg.Redis.DB,
			})

			// Initialize Snowflake node (worker ID from config or env)
			node := sonyflake.NewSonyflake(sonyflake.Settings{})

			execSvc = services.NewExecutionService(db, rdb, node)
			execCtrl = controllers.NewExecutionController(execSvc)

			// Workflow execution service and controller (Phase 33) - uses same snowflake node
			workflowExecSvc := services.NewWorkflowExecutionService(db, sshExecutor, node)
			workflowExecCtrl = controllers.NewWorkflowExecutionController(workflowExecSvc, approvalSvc)

			// Approval controller (Phase 35) - uses same workflow execution service for triggering approved executions
			approvalCtrl = controllers.NewApprovalController(approvalSvc, workflowExecSvc, cfg.WeCom.Token, cfg.WeCom.EncodingAESKey)

			// Start execution worker with pub/sub for WebSocket streaming
			pubsubSvc := services.NewPubSubService(rdb)
			worker := services.NewExecutionWorker(db, rdb, execSvc, hostSvc, scriptSvc, sshExecutor, pubsubSvc, cfg.SSH.MaxConcurrency)
			worker.Start()

			// WebSocket handler for real-time execution streaming
			wsHandler = services.NewWebSocketHandler(pubsubSvc)

			// TODO: Stop worker gracefully on shutdown
			_ = worker
		}

		RegisterWorkflowRoutes(v1, jwtMiddleware, workflowCtrl, workflowExecCtrl)

		// Approval routes (Phase 35)
		if approvalCtrl != nil {
			RegisterApprovalRoutes(v1, jwtMiddleware, approvalCtrl)
		}

		// Settings service and controller (no Redis required)
		settingsSvc := services.NewSettingsService(db)
		settingsCtrl := controllers.NewSettingsController(settingsSvc)
		RegisterSettingsRoutes(v1, jwtMiddleware, settingsCtrl)

		RegisterExecutionRoutes(v1, execCtrl, jwtMiddleware, casbinSvc)
		if wsHandler != nil {
			RegisterWebSocketRoutes(r, wsHandler, jwtMiddleware)
		}
	} else {
		logger.L().Warn("database unavailable, skipping API route registration")
	}

	return r
}
