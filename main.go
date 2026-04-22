package main

import (
	"log"

	"som-platform/config"
	"som-platform/middleware"
	"som-platform/models"
	"som-platform/pkg/logger"
	"som-platform/routes"
	"som-platform/services"

	jwt "github.com/appleboy/gin-jwt/v2"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

func seedDefaultRoles(db *gorm.DB) {
	defaultRoles := []models.Role{
		{Name: "admin", Description: "Administrator"},
		{Name: "operator", Description: "Operator"},
		{Name: "viewer", Description: "Viewer"},
	}
	for _, role := range defaultRoles {
		db.Where(models.Role{Name: role.Name}).FirstOrCreate(&role)
	}
}

func seedDefaultMenus(db *gorm.DB) {
	menus := []models.Menu{
		{Name: "仪表盘", Path: "/", Icon: "dashboard", SortOrder: 1},
		{Name: "监控中心", Path: "", Icon: "monitoring", SortOrder: 2},
		{Name: "资产管理", Path: "", Icon: "assets", SortOrder: 3},
	}

	monitoringChildren := []models.Menu{
		{Name: "监控看板", Path: "/monitoring", SortOrder: 1},
		{Name: "告警管理", Path: "/monitoring/alerts", SortOrder: 2},
	}
	assetChildren := []models.Menu{
		{Name: "资产概览", Path: "/assets", SortOrder: 1},
	}

	for _, m := range menus {
		var existing models.Menu
		db.Where("name = ? AND parent_id = 0", m.Name).First(&existing)
		if existing.ID == 0 {
			db.Create(&m)
		}
	}

	var monitorParent models.Menu
	db.Where("name = ?", "监控中心").First(&monitorParent)
	for _, child := range monitoringChildren {
		var existing models.Menu
		db.Where("name = ? AND parent_id = ?", child.Name, monitorParent.ID).First(&existing)
		if existing.ID == 0 {
			child.ParentID = monitorParent.ID
			db.Create(&child)
		}
	}

	var assetParent models.Menu
	db.Where("name = ?", "资产管理").First(&assetParent)
	for _, child := range assetChildren {
		var existing models.Menu
		db.Where("name = ? AND parent_id = ?", child.Name, assetParent.ID).First(&existing)
		if existing.ID == 0 {
			child.ParentID = assetParent.ID
			db.Create(&child)
		}
	}
}

func main() {
	// Load config
	cfg := config.Load()

	// Init logger
	logger.Init(cfg.Log.Level)
	logger.L().Info("config loaded", zap.String("server_port", cfg.Server.Port))

	// Init database (graceful: if MySQL unavailable, db will be nil)
	db, err := models.InitDB(cfg.Database)
	if err != nil {
		logger.L().Warn("database connection failed, running without DB", zap.Error(err))
		log.Printf("WARNING: database unavailable: %v", err)
	}

	// Seed default roles
	if db != nil {
		seedDefaultRoles(db)
		seedDefaultMenus(db)
	}

	// Init Casbin (only if DB available)
	var casbinSvc *services.CasbinService
	if db != nil {
		casbinSvc, err = services.InitCasbin(db)
		if err != nil {
			logger.L().Warn("casbin initialization failed", zap.Error(err))
		}
	}

	// Init JWT middleware (only if DB available)
	var jwtMW *jwt.GinJWTMiddleware
	if db != nil {
		jwtMW, err = middleware.AuthMiddleware(cfg.JWT, db)
		if err != nil {
			logger.L().Fatal("failed to init JWT middleware", zap.Error(err))
		}
	}

	// Setup routes
	r := routes.Setup(db, casbinSvc, jwtMW, cfg)

	logger.L().Info("server starting", zap.String("port", cfg.Server.Port))
	if err := r.Run(":" + cfg.Server.Port); err != nil {
		logger.L().Fatal("server failed to start", zap.Error(err))
	}
}
