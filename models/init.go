package models

import (
	"fmt"
	"log"

	"som-platform/config"
	cmdb "som-platform/models/cmdb"
	"som-platform/pkg/logger"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func InitDB(cfg config.DatabaseConfig) (*gorm.DB, error) {
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%d)/%s?charset=%s&parseTime=True&loc=Local",
		cfg.Username, cfg.Password, cfg.Host, cfg.Port, cfg.DBName, cfg.Charset)
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{
		Logger: logger.NewGormZapLogger(logger.L()),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect database: %w", err)
	}

	if err := db.AutoMigrate(
		&User{}, &Role{}, &Menu{}, &AuditLog{}, &PasswordReset{},
		&Alert{},
		&Credential{}, &Host{}, &Script{}, &HostCredential{},
		&Execution{}, &HostExecution{}, &K8sCluster{}, &ClusterUser{},
		&UserApprovalRecord{},
		&Announcement{}, &UserAnnouncementRead{}, // Phase 13: Announcement system
		&PrometheusConfig{},                           // Phase 18: Prometheus configuration
		&AlertRule{},                                  // Phase 29: Prometheus alert rules (env migration)
		&Workflow{}, &WorkflowNode{}, &WorkflowEdge{}, // Phase 32: Workflow canvas
		&WorkflowExecution{}, &WorkflowExecutionLog{}, // Phase 33: Workflow execution
		&DeliveryGitProvider{}, &DeliveryArgoCDInstance{}, &DeliveryPlatformSetting{},
		&DeliveryProject{}, &DeliveryEnvironment{}, &DeliveryCluster{},
		&DeliveryTemplate{}, &DeliveryTemplateVersion{}, &DeliveryApp{}, &DeliveryApprovalPolicy{},
		&DeliveryRelease{}, &DeliveryReleaseChange{}, &DeliveryApproval{},
		&DeliveryRuntimeApproval{}, &DeliveryOperation{}, // GitOps delivery
	); err != nil {
		log.Printf("warning: AutoMigrate failed: %v", err)
	}

	// CMDB tables AutoMigrate (Phase 1a)
	if err := cmdb.AutoMigrate(db); err != nil {
		log.Printf("warning: CMDB AutoMigrate failed: %v", err)
	}

	// Seed built-in CMDB models
	if err := cmdb.SeedBuiltinModels(db); err != nil {
		log.Printf("warning: CMDB seed failed: %v", err)
	}

	// Custom migrations for schema changes that AutoMigrate can't handle
	if err := runCustomMigrations(db); err != nil {
		log.Printf("warning: custom migrations failed: %v", err)
	}

	return db, nil
}

// runCustomMigrations handles schema changes that require custom SQL
func runCustomMigrations(db *gorm.DB) error {
	// Phase 29: Drop old cluster_id column from alert_rules if it exists
	// AutoMigrate can't remove columns, so we do it manually
	var columnExists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'alert_rules' AND column_name = 'cluster_id'").Scan(&columnExists)
	if columnExists {
		if err := db.Exec("ALTER TABLE alert_rules DROP COLUMN cluster_id").Error; err != nil {
			return fmt.Errorf("failed to drop cluster_id column: %w", err)
		}
		log.Println("migration: dropped cluster_id column from alert_rules")
	}

	// Phase 29: Add cluster_id to prometheus_configs if it doesn't exist
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'prometheus_configs' AND column_name = 'cluster_id'").Scan(&columnExists)
	if !columnExists {
		if err := db.Exec("ALTER TABLE prometheus_configs ADD COLUMN cluster_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER environment").Error; err != nil {
			return fmt.Errorf("failed to add cluster_id column to prometheus_configs: %w", err)
		}
		log.Println("migration: added cluster_id column to prometheus_configs")
	}

	// Remove legacy asset management data. Menus are persisted in the database, so code
	// deletion alone cannot hide old menu rows from existing environments.
	if tableExists(db, "menus") {
		if err := db.Exec(`
			DELETE FROM menus
			WHERE path IN ('/assets', '/assets/servers', '/assets/services')
			   OR name = '资产概览'
		`).Error; err != nil {
			return fmt.Errorf("failed to remove legacy asset menus: %w", err)
		}
	}

	if tableExists(db, "casbin_rule") {
		if err := db.Exec(`
			DELETE FROM casbin_rule
			WHERE v1 = '/assets'
			   OR v1 = '/api/v1/assets'
			   OR v1 LIKE '/api/v1/assets/%'
		`).Error; err != nil {
			return fmt.Errorf("failed to remove legacy asset policies: %w", err)
		}
	}

	for _, tableName := range []string{"asset_tags", "services", "servers"} {
		if err := db.Exec("DROP TABLE IF EXISTS " + tableName).Error; err != nil {
			return fmt.Errorf("failed to drop legacy asset table %s: %w", tableName, err)
		}
	}

	if tableExists(db, "delivery_template_versions") {
		var hasDeletedAtInUnique bool
		db.Raw(`
			SELECT COUNT(*) > 0
			FROM information_schema.statistics
			WHERE table_schema = DATABASE()
			  AND table_name = 'delivery_template_versions'
			  AND index_name = 'idx_delivery_template_version'
			  AND column_name = 'deleted_at'
		`).Scan(&hasDeletedAtInUnique)
		if !hasDeletedAtInUnique {
			if err := db.Exec(`
				ALTER TABLE delivery_template_versions
				  DROP INDEX idx_delivery_template_version,
				  ADD UNIQUE KEY idx_delivery_template_version (template_id, chart_version, deleted_at)
			`).Error; err != nil {
				return fmt.Errorf("failed to update delivery_template_versions unique index: %w", err)
			}
			log.Println("migration: updated delivery_template_versions unique index to include deleted_at")
		}
	}

	if tableExists(db, "delivery_projects") {
		projectColumns := []struct {
			name string
			sql  string
		}{
			{"bootstrap_status", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_status VARCHAR(30) NOT NULL DEFAULT 'pending' COMMENT '项目初始化状态' AFTER status"},
			{"bootstrap_mr_url", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_mr_url VARCHAR(500) NULL COMMENT '项目初始化MR地址' AFTER bootstrap_status"},
			{"bootstrap_mr_iid", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_mr_iid VARCHAR(50) NULL COMMENT '项目初始化MR IID' AFTER bootstrap_mr_url"},
			{"bootstrap_source_branch", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_source_branch VARCHAR(150) NULL COMMENT '项目初始化源分支' AFTER bootstrap_mr_iid"},
			{"bootstrap_target_branch", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_target_branch VARCHAR(150) NULL COMMENT '项目初始化目标分支' AFTER bootstrap_source_branch"},
			{"bootstrap_commit", "ALTER TABLE delivery_projects ADD COLUMN bootstrap_commit VARCHAR(100) NULL COMMENT '项目初始化提交ID' AFTER bootstrap_target_branch"},
			{"bootstrapped_at", "ALTER TABLE delivery_projects ADD COLUMN bootstrapped_at DATETIME(3) NULL COMMENT '项目初始化完成时间' AFTER bootstrap_commit"},
		}
		for _, column := range projectColumns {
			if err := addColumnIfMissing(db, "delivery_projects", column.name, column.sql); err != nil {
				return err
			}
		}
		if err := addIndexIfMissing(db, "delivery_projects", "idx_delivery_projects_bootstrap_status", "ALTER TABLE delivery_projects ADD KEY idx_delivery_projects_bootstrap_status (bootstrap_status)"); err != nil {
			return err
		}
	}

	if tableExists(db, "delivery_argocd_instances") {
		if err := addColumnIfMissing(db, "delivery_argocd_instances", "insecure_skip_tls_verify", "ALTER TABLE delivery_argocd_instances ADD COLUMN insecure_skip_tls_verify TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否跳过TLS证书校验' AFTER namespace"); err != nil {
			return err
		}
	}

	if tableExists(db, "delivery_environments") {
		environmentColumns := []struct {
			name string
			sql  string
		}{
			{"argocd_instance_id", "ALTER TABLE delivery_environments ADD COLUMN argocd_instance_id BIGINT UNSIGNED NULL COMMENT '绑定的Argo CD实例ID' AFTER git_branch"},
			{"bootstrap_status", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_status VARCHAR(30) NOT NULL DEFAULT 'pending' COMMENT '初始化状态' AFTER approval_policy_id"},
			{"bootstrap_mr_url", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_mr_url VARCHAR(500) NOT NULL DEFAULT '' COMMENT '初始化MR地址' AFTER bootstrap_status"},
			{"bootstrap_mr_iid", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_mr_iid VARCHAR(50) NOT NULL DEFAULT '' COMMENT '初始化MR IID' AFTER bootstrap_mr_url"},
			{"bootstrap_source_branch", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_source_branch VARCHAR(150) NOT NULL DEFAULT '' COMMENT '初始化源分支' AFTER bootstrap_mr_iid"},
			{"bootstrap_target_branch", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_target_branch VARCHAR(150) NOT NULL DEFAULT '' COMMENT '初始化目标分支' AFTER bootstrap_source_branch"},
			{"bootstrap_commit", "ALTER TABLE delivery_environments ADD COLUMN bootstrap_commit VARCHAR(100) NOT NULL DEFAULT '' COMMENT '初始化提交ID' AFTER bootstrap_target_branch"},
			{"bootstrapped_at", "ALTER TABLE delivery_environments ADD COLUMN bootstrapped_at DATETIME(3) NULL COMMENT '初始化完成时间' AFTER bootstrap_commit"},
			{"lifecycle_status", "ALTER TABLE delivery_environments ADD COLUMN lifecycle_status VARCHAR(30) NOT NULL DEFAULT 'active' COMMENT '生命周期状态' AFTER bootstrapped_at"},
			{"decommission_mr_url", "ALTER TABLE delivery_environments ADD COLUMN decommission_mr_url VARCHAR(500) NOT NULL DEFAULT '' COMMENT '下线MR地址' AFTER lifecycle_status"},
			{"decommission_mr_iid", "ALTER TABLE delivery_environments ADD COLUMN decommission_mr_iid VARCHAR(50) NOT NULL DEFAULT '' COMMENT '下线MR IID' AFTER decommission_mr_url"},
			{"decommission_source_branch", "ALTER TABLE delivery_environments ADD COLUMN decommission_source_branch VARCHAR(150) NOT NULL DEFAULT '' COMMENT '下线源分支' AFTER decommission_mr_iid"},
			{"decommission_target_branch", "ALTER TABLE delivery_environments ADD COLUMN decommission_target_branch VARCHAR(150) NOT NULL DEFAULT '' COMMENT '下线目标分支' AFTER decommission_source_branch"},
			{"decommission_commit", "ALTER TABLE delivery_environments ADD COLUMN decommission_commit VARCHAR(100) NOT NULL DEFAULT '' COMMENT '下线提交ID' AFTER decommission_target_branch"},
			{"decommissioned_at", "ALTER TABLE delivery_environments ADD COLUMN decommissioned_at DATETIME(3) NULL COMMENT '下线完成时间' AFTER decommission_commit"},
			{"decommission_synced_at", "ALTER TABLE delivery_environments ADD COLUMN decommission_synced_at DATETIME(3) NULL COMMENT '下线同步时间' AFTER decommissioned_at"},
		}
		for _, column := range environmentColumns {
			if err := addColumnIfMissing(db, "delivery_environments", column.name, column.sql); err != nil {
				return err
			}
		}
		if err := addIndexIfMissing(db, "delivery_environments", "idx_delivery_environments_bootstrap_status", "ALTER TABLE delivery_environments ADD KEY idx_delivery_environments_bootstrap_status (bootstrap_status)"); err != nil {
			return err
		}
		if err := addIndexIfMissing(db, "delivery_environments", "idx_delivery_environments_lifecycle_status", "ALTER TABLE delivery_environments ADD KEY idx_delivery_environments_lifecycle_status (lifecycle_status)"); err != nil {
			return err
		}
		if err := migrateColumnIfBothExist(db, "delivery_environments", "argo_cd_instance_id", "argocd_instance_id"); err != nil {
			return err
		}
		if err := dropForeignKeyIfExists(db, "delivery_environments", "fk_delivery_environments_argo_cd_instance"); err != nil {
			return err
		}
		if err := dropIndexIfExists(db, "delivery_environments", "idx_delivery_environments_argo_cd_instance_id"); err != nil {
			return err
		}
		if err := dropColumnIfExists(db, "delivery_environments", "argo_cd_instance_id"); err != nil {
			return err
		}
		if err := addIndexIfMissing(db, "delivery_environments", "idx_delivery_environments_argocd_instance_id", "ALTER TABLE delivery_environments ADD KEY idx_delivery_environments_argocd_instance_id (argocd_instance_id)"); err != nil {
			return err
		}
		if err := dropColumnIfExists(db, "delivery_environments", "bootstrap_mri_id"); err != nil {
			return err
		}
		if err := dropColumnIfExists(db, "delivery_environments", "decommission_mri_id"); err != nil {
			return err
		}
	}

	if tableExists(db, "delivery_clusters") {
		clusterColumns := []struct {
			name string
			sql  string
		}{
			{"argocd_instance_id", "ALTER TABLE delivery_clusters ADD COLUMN argocd_instance_id BIGINT UNSIGNED NULL COMMENT '绑定的Argo CD实例ID' AFTER project_id"},
			{"access_mode", "ALTER TABLE delivery_clusters ADD COLUMN access_mode VARCHAR(30) NOT NULL DEFAULT 'register' COMMENT '集群接入模式' AFTER name"},
		}
		for _, column := range clusterColumns {
			if err := addColumnIfMissing(db, "delivery_clusters", column.name, column.sql); err != nil {
				return err
			}
		}
		if err := addIndexIfMissing(db, "delivery_clusters", "idx_delivery_clusters_argocd_instance_id", "ALTER TABLE delivery_clusters ADD KEY idx_delivery_clusters_argocd_instance_id (argocd_instance_id)"); err != nil {
			return err
		}
		if err := addIndexIfMissing(db, "delivery_clusters", "idx_delivery_clusters_access_mode", "ALTER TABLE delivery_clusters ADD KEY idx_delivery_clusters_access_mode (access_mode)"); err != nil {
			return err
		}
		if err := migrateColumnIfBothExist(db, "delivery_clusters", "argo_cd_instance_id", "argocd_instance_id"); err != nil {
			return err
		}
		if err := dropForeignKeyIfExists(db, "delivery_clusters", "fk_delivery_clusters_argo_cd_instance"); err != nil {
			return err
		}
		if err := dropIndexIfExists(db, "delivery_clusters", "idx_delivery_clusters_argo_cd_instance_id"); err != nil {
			return err
		}
		if err := dropColumnIfExists(db, "delivery_clusters", "argo_cd_instance_id"); err != nil {
			return err
		}
	}

	return nil
}

func tableExists(db *gorm.DB, tableName string) bool {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?", tableName).Scan(&exists)
	return exists
}

func addColumnIfMissing(db *gorm.DB, tableName string, columnName string, sql string) error {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", tableName, columnName).Scan(&exists)
	if exists {
		return nil
	}
	if err := db.Exec(sql).Error; err != nil {
		return fmt.Errorf("failed to add column %s.%s: %w", tableName, columnName, err)
	}
	log.Printf("migration: added column %s.%s", tableName, columnName)
	return nil
}

func addIndexIfMissing(db *gorm.DB, tableName string, indexName string, sql string) error {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?", tableName, indexName).Scan(&exists)
	if exists {
		return nil
	}
	if err := db.Exec(sql).Error; err != nil {
		return fmt.Errorf("failed to add index %s.%s: %w", tableName, indexName, err)
	}
	log.Printf("migration: added index %s.%s", tableName, indexName)
	return nil
}

func dropIndexIfExists(db *gorm.DB, tableName string, indexName string) error {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?", tableName, indexName).Scan(&exists)
	if !exists {
		return nil
	}
	if err := db.Exec(fmt.Sprintf("ALTER TABLE %s DROP INDEX %s", tableName, indexName)).Error; err != nil {
		return fmt.Errorf("failed to drop index %s.%s: %w", tableName, indexName, err)
	}
	log.Printf("migration: dropped index %s.%s", tableName, indexName)
	return nil
}

func dropForeignKeyIfExists(db *gorm.DB, tableName string, constraintName string) error {
	var exists bool
	db.Raw(`
		SELECT COUNT(*) > 0
		FROM information_schema.table_constraints
		WHERE table_schema = DATABASE()
		  AND table_name = ?
		  AND constraint_name = ?
		  AND constraint_type = 'FOREIGN KEY'
	`, tableName, constraintName).Scan(&exists)
	if !exists {
		return nil
	}
	if err := db.Exec(fmt.Sprintf("ALTER TABLE %s DROP FOREIGN KEY %s", tableName, constraintName)).Error; err != nil {
		return fmt.Errorf("failed to drop foreign key %s.%s: %w", tableName, constraintName, err)
	}
	log.Printf("migration: dropped foreign key %s.%s", tableName, constraintName)
	return nil
}

func dropColumnIfExists(db *gorm.DB, tableName string, columnName string) error {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", tableName, columnName).Scan(&exists)
	if !exists {
		return nil
	}
	if err := db.Exec(fmt.Sprintf("ALTER TABLE %s DROP COLUMN %s", tableName, columnName)).Error; err != nil {
		return fmt.Errorf("failed to drop column %s.%s: %w", tableName, columnName, err)
	}
	log.Printf("migration: dropped column %s.%s", tableName, columnName)
	return nil
}

func columnExists(db *gorm.DB, tableName string, columnName string) bool {
	var exists bool
	db.Raw("SELECT COUNT(*) > 0 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?", tableName, columnName).Scan(&exists)
	return exists
}

func migrateColumnIfBothExist(db *gorm.DB, tableName string, oldColumn string, newColumn string) error {
	if !columnExists(db, tableName, oldColumn) || !columnExists(db, tableName, newColumn) {
		return nil
	}
	sql := fmt.Sprintf("UPDATE %s SET %s = %s WHERE %s IS NULL AND %s IS NOT NULL", tableName, newColumn, oldColumn, newColumn, oldColumn)
	if err := db.Exec(sql).Error; err != nil {
		return fmt.Errorf("failed to migrate column %s.%s to %s: %w", tableName, oldColumn, newColumn, err)
	}
	log.Printf("migration: copied column %s.%s to %s", tableName, oldColumn, newColumn)
	return nil
}
