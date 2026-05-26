package services

import (
	"encoding/json"
	"fmt"

	"som-platform/models"

	"gorm.io/gorm"
)

// WeComConfig represents the WeCom (企业微信) configuration stored in system_settings
type WeComConfig struct {
	WebhookURL     string `json:"webhook_url"`
	Token          string `json:"token"`
	EncodingAESKey string `json:"encoding_aes_key"`
	PlatformURL    string `json:"platform_url"`
	Enabled        bool   `json:"enabled"`
}

// SettingsService handles system configuration stored in the system_settings table
type SettingsService struct {
	db *gorm.DB
}

// NewSettingsService creates a new SettingsService
func NewSettingsService(db *gorm.DB) *SettingsService {
	return &SettingsService{db: db}
}

// GetSetting retrieves a setting value by key
func (s *SettingsService) GetSetting(key string) (string, error) {
	var setting models.SystemSetting
	if err := s.db.Where("setting_key = ?", key).First(&setting).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			return "", nil
		}
		return "", fmt.Errorf("failed to get setting %s: %w", key, err)
	}
	return setting.SettingValue, nil
}

// SetSetting upserts a setting value by key
func (s *SettingsService) SetSetting(key, value string) error {
	var setting models.SystemSetting
	result := s.db.Where("setting_key = ?", key).First(&setting)
	if result.Error != nil {
		if result.Error == gorm.ErrRecordNotFound {
			// Create new setting
			setting = models.SystemSetting{
				SettingKey:   key,
				SettingValue: value,
			}
			if err := s.db.Create(&setting).Error; err != nil {
				return fmt.Errorf("failed to create setting %s: %w", key, err)
			}
			return nil
		}
		return fmt.Errorf("failed to query setting %s: %w", key, result.Error)
	}

	// Update existing setting
	setting.SettingValue = value
	if err := s.db.Save(&setting).Error; err != nil {
		return fmt.Errorf("failed to update setting %s: %w", key, err)
	}
	return nil
}

// GetWeComConfig retrieves the WeCom configuration from system_settings
func (s *SettingsService) GetWeComConfig() (*WeComConfig, error) {
	val, err := s.GetSetting("wecom")
	if err != nil {
		return nil, fmt.Errorf("failed to get wecom config: %w", err)
	}
	if val == "" {
		return &WeComConfig{}, nil
	}

	var config WeComConfig
	if err := json.Unmarshal([]byte(val), &config); err != nil {
		return nil, fmt.Errorf("failed to unmarshal wecom config: %w", err)
	}
	return &config, nil
}

// UpdateWeComConfig saves the WeCom configuration to system_settings
func (s *SettingsService) UpdateWeComConfig(wecom WeComConfig) error {
	data, err := json.Marshal(wecom)
	if err != nil {
		return fmt.Errorf("failed to marshal wecom config: %w", err)
	}
	return s.SetSetting("wecom", string(data))
}
