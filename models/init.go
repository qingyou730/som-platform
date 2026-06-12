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
		&Server{}, &Service{}, &AssetTag{}, &Alert{},
		&Credential{}, &Host{}, &Script{}, &HostCredential{},
		&Execution{}, &HostExecution{}, &K8sCluster{}, &ClusterUser{},
		&UserApprovalRecord{},
		&Announcement{}, &UserAnnouncementRead{}, // Phase 13: Announcement system
		&PrometheusConfig{}, // Phase 18: Prometheus configuration
		&AlertRule{}, // Phase 29: Prometheus alert rules (env migration)
		&Workflow{}, &WorkflowNode{}, &WorkflowEdge{}, // Phase 32: Workflow canvas
		&WorkflowExecution{}, &WorkflowExecutionLog{}, // Phase 33: Workflow execution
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

	return nil
}
