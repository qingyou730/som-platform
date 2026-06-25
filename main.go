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
	type menuSeed struct {
		Name      string
		Aliases   []string
		Path      string
		Icon      string
		SortOrder int
		Children  []menuSeed
	}

	menus := []menuSeed{
		{Name: "仪表盘", Path: "/", Icon: "dashboard", SortOrder: 1},
		{Name: "监控中心", Icon: "monitoring", SortOrder: 2, Children: []menuSeed{
			{Name: "监控看板", Path: "/monitoring", SortOrder: 1},
			{Name: "告警管理", Path: "/monitoring/alerts", SortOrder: 2},
			{Name: "告警规则", Path: "/monitoring/alert-rules", SortOrder: 3},
			{Name: "Prometheus 配置", Path: "/monitoring/configs", SortOrder: 4},
		}},
		{Name: "资产管理", Aliases: []string{"配置管理"}, Icon: "appstore", SortOrder: 3, Children: []menuSeed{
			{Name: "模型管理", Path: "/cmdb/models", SortOrder: 1},
			{Name: "配置实例", Path: "/cmdb/instances", SortOrder: 2},
			{Name: "业务拓扑", Path: "/cmdb/topology", SortOrder: 3},
			{Name: "关联拓扑图", Path: "/cmdb/graph", SortOrder: 4},
			{Name: "搜索", Path: "/cmdb/search", SortOrder: 5},
			{Name: "自动发现", Path: "/cmdb/discovery", SortOrder: 6},
			{Name: "CMDB报表", Path: "/cmdb/reports", SortOrder: 7},
			{Name: "变更记录", Path: "/cmdb/changes", SortOrder: 8},
		}},
		{Name: "GitOps发布", Icon: "delivery", SortOrder: 4, Children: []menuSeed{
			{Name: "项目", Path: "/delivery/projects", SortOrder: 1},
			{Name: "环境", Path: "/delivery/environments", SortOrder: 2},
			{Name: "集群接入", Path: "/delivery/clusters", SortOrder: 3},
			{Name: "模板", Path: "/delivery/templates", SortOrder: 4},
			{Name: "服务实例", Path: "/delivery/apps", SortOrder: 5},
			{Name: "发布单", Path: "/delivery/releases", SortOrder: 6},
			{Name: "平台配置", Path: "/delivery/settings", SortOrder: 7},
		}},
		{Name: "工作流", Icon: "workflow", SortOrder: 5, Children: []menuSeed{
			{Name: "工作流列表", Path: "/workflows", SortOrder: 1},
			{Name: "审批管理", Path: "/approvals", Icon: "audit", SortOrder: 2},
		}},
		{Name: "Kubernetes", Icon: "kubernetes", SortOrder: 6, Children: []menuSeed{
			{Name: "集群管理", Path: "/kubernetes", SortOrder: 1},
			{Name: "集群总览", Path: "/kubernetes/overview", SortOrder: 2},
			{Name: "Workloads", SortOrder: 3, Children: []menuSeed{
				{Name: "Pods", Path: "/kubernetes/workloads/namespaces/:namespace/pods", SortOrder: 1},
				{Name: "Deployments", Path: "/kubernetes/workloads/namespaces/:namespace/deployments", SortOrder: 2},
				{Name: "Services", Path: "/kubernetes/workloads/namespaces/:namespace/services", SortOrder: 3},
				{Name: "ConfigMaps", Path: "/kubernetes/workloads/namespaces/:namespace/configmaps", SortOrder: 4},
				{Name: "Secrets", Path: "/kubernetes/workloads/namespaces/:namespace/secrets", SortOrder: 5},
			}},
			{Name: "弹性伸缩", Path: "/kubernetes/workloads/hpa", SortOrder: 4},
		}},
		{Name: "运维", Icon: "operations", SortOrder: 7, Children: []menuSeed{
			{Name: "凭证管理", Path: "/operations/credentials", SortOrder: 1},
			{Name: "主机管理", Path: "/operations/hosts", SortOrder: 2},
			{Name: "脚本管理", Path: "/operations/scripts", SortOrder: 3},
			{Name: "执行历史", Path: "/operations/executions", SortOrder: 4},
			{Name: "用户管理", Path: "/operations/users", SortOrder: 5},
			{Name: "用户审批", Path: "/operations/pending-users", SortOrder: 6},
			{Name: "系统公告", Path: "/announcements", SortOrder: 7},
		}},
		{Name: "系统管理", Icon: "setting", SortOrder: 8, Children: []menuSeed{
			{Name: "系统设置", Path: "/settings", SortOrder: 1},
		}},
	}

	var upsertMenu func(seed menuSeed, parentID uint)
	upsertMenu = func(seed menuSeed, parentID uint) {
		var existing models.Menu
		names := append([]string{seed.Name}, seed.Aliases...)
		db.Where("name IN ? AND parent_id = ?", names, parentID).First(&existing)
		if existing.ID == 0 {
			existing = models.Menu{
				Name:      seed.Name,
				Path:      seed.Path,
				Icon:      seed.Icon,
				ParentID:  parentID,
				SortOrder: seed.SortOrder,
				IsActive:  true,
			}
			db.Create(&existing)
		} else {
			db.Model(&existing).Updates(map[string]interface{}{
				"name":       seed.Name,
				"path":       seed.Path,
				"icon":       seed.Icon,
				"sort_order": seed.SortOrder,
				"is_active":  true,
			})
		}

		for _, child := range seed.Children {
			upsertMenu(child, existing.ID)
		}
	}

	for _, menu := range menus {
		upsertMenu(menu, 0)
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
