package services

import (
	"errors"

	"som-platform/models"

	"gorm.io/gorm"
)

// PrometheusConfigService handles business logic for Prometheus configuration CRUD
type PrometheusConfigService struct {
	db *gorm.DB
}

// NewPrometheusConfigService creates a new PrometheusConfigService
func NewPrometheusConfigService(db *gorm.DB) *PrometheusConfigService {
	return &PrometheusConfigService{db: db}
}

// List returns all Prometheus configurations
func (s *PrometheusConfigService) List() ([]models.PrometheusConfig, error) {
	var configs []models.PrometheusConfig
	err := s.db.Order("is_default DESC, created_at DESC").Find(&configs).Error
	return configs, err
}

// GetByID returns a single Prometheus configuration by ID
func (s *PrometheusConfigService) GetByID(id uint) (*models.PrometheusConfig, error) {
	var config models.PrometheusConfig
	if err := s.db.First(&config, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("prometheus config not found")
		}
		return nil, err
	}
	return &config, nil
}

// GetByEnv returns the default Prometheus configuration for a given environment
func (s *PrometheusConfigService) GetByEnv(env string) (*models.PrometheusConfig, error) {
	var config models.PrometheusConfig
	// Try to find the config by environment first
	err := s.db.Where("environment = ?", env).First(&config).Error
	if err == nil {
		return &config, nil
	}
	if errors.Is(err, gorm.ErrRecordNotFound) {
		// Fallback: find default config
		err = s.db.Where("is_default = ?", true).First(&config).Error
		if err == nil {
			return &config, nil
		}
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("no prometheus config found for environment: " + env)
		}
	}
	return nil, err
}

// GetDefault returns the default Prometheus configuration
func (s *PrometheusConfigService) GetDefault() (*models.PrometheusConfig, error) {
	var config models.PrometheusConfig
	err := s.db.Where("is_default = ?", true).First(&config).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("no default prometheus config set")
		}
		return nil, err
	}
	return &config, nil
}

// Create creates a new Prometheus configuration
func (s *PrometheusConfigService) Create(cfg *models.PrometheusConfig) error {
	// If this config is set as default, unset other defaults first
	if cfg.IsDefault {
		if err := s.db.Model(&models.PrometheusConfig{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
			return err
		}
	}
	return s.db.Create(cfg).Error
}

// Update updates an existing Prometheus configuration
func (s *PrometheusConfigService) Update(id uint, updates map[string]interface{}) error {
	// If setting as default, unset other defaults first
	if isDefault, ok := updates["isDefault"].(bool); ok && isDefault {
		if err := s.db.Model(&models.PrometheusConfig{}).Where("is_default = ?", true).Update("is_default", false).Error; err != nil {
			return err
		}
	}
	return s.db.Model(&models.PrometheusConfig{}).Where("id = ?", id).Updates(updates).Error
}

// Delete soft-deletes a Prometheus configuration
func (s *PrometheusConfigService) Delete(id uint) error {
	return s.db.Delete(&models.PrometheusConfig{}, id).Error
}
