package models

import (
	"fmt"
	"log"

	"som-platform/config"

	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

func InitDB(cfg config.DatabaseConfig) (*gorm.DB, error) {
	dsn := fmt.Sprintf("%s:%s@tcp(%s:%d)/%s?charset=%s&parseTime=True&loc=Local",
		cfg.Username, cfg.Password, cfg.Host, cfg.Port, cfg.DBName, cfg.Charset)
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})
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
	); err != nil {
		log.Printf("warning: AutoMigrate failed: %v", err)
	}

	return db, nil
}
