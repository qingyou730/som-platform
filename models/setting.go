package models

import (
	"time"
)

// SystemSetting represents a system-level configuration entry (key-value store)
type SystemSetting struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	SettingKey   string    `gorm:"type:varchar(100);uniqueIndex;not null" json:"settingKey"`
	SettingValue string    `gorm:"type:text" json:"settingValue"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

// TableName returns the table name for SystemSetting
func (SystemSetting) TableName() string {
	return "system_settings"
}
