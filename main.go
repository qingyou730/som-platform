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

func seedAdminUser(db *gorm.DB) {
	var user models.User
	if err := db.Where("email = ?", "admin@som.com").First(&user).Error; err != nil {
		log.Printf("seedAdminUser: admin user not found, skipping")
		return
	}

	var adminRole models.Role
	if err := db.Where("name = ?", "admin").First(&adminRole).Error; err != nil {
		log.Printf("seedAdminUser: admin role not found, skipping")
		return
	}

	if user.RoleID == adminRole.ID {
		log.Printf("seedAdminUser: admin user already has correct role (id=%d)", adminRole.ID)
		return
	}

	oldRoleID := user.RoleID
	user.RoleID = adminRole.ID
	if err := db.Save(&user).Error; err != nil {
		log.Printf("seedAdminUser: failed to update role: %v", err)
		return
	}
	log.Printf("seedAdminUser: updated admin user role from %d to %d", oldRoleID, adminRole.ID)
}

func seedDefaultMenus(db *gorm.DB) {
	menus := []models.Menu{
		{Name: "仪表盘", Path: "/", Icon: "dashboard", SortOrder: 1},
		{Name: "监控中心", Path: "", Icon: "monitoring", SortOrder: 2},
		{Name: "配置管理", Path: "", Icon: "appstore", SortOrder: 3},
		{Name: "资产管理", Path: "", Icon: "assets", SortOrder: 4},
	}

	monitoringChildren := []models.Menu{
		{Name: "监控看板", Path: "/monitoring", SortOrder: 1},
		{Name: "告警管理", Path: "/monitoring/alerts", SortOrder: 2},
	}
	cmdbChildren := []models.Menu{
		{Name: "模型管理", Path: "/cmdb/models", SortOrder: 1},
		{Name: "配置实例", Path: "/cmdb/instances", SortOrder: 2},
		{Name: "业务拓扑", Path: "/cmdb/topology", SortOrder: 3},
		{Name: "关联拓扑图", Path: "/cmdb/graph", SortOrder: 4},
		{Name: "搜索", Path: "/cmdb/search", SortOrder: 5},
		{Name: "自动发现", Path: "/cmdb/discovery", SortOrder: 6},
		{Name: "CMDB报表", Path: "/cmdb/reports", SortOrder: 7},
		{Name: "变更记录", Path: "/cmdb/changes", SortOrder: 8},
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

	var cmdbParent models.Menu
	db.Where("name = ?", "配置管理").First(&cmdbParent)
	for _, child := range cmdbChildren {
		var existing models.Menu
		db.Where("name = ? AND parent_id = ?", child.Name, cmdbParent.ID).First(&existing)
		if existing.ID == 0 {
			child.ParentID = cmdbParent.ID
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
		seedAdminUser(db)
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
