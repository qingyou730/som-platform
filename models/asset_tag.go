package models

import (
	"time"
)

type AssetTag struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Name      string    `gorm:"type:varchar(100);uniqueIndex" json:"name"`
	Color     string    `gorm:"type:varchar(20);default:'#1890ff'" json:"color"`
	CreatedAt time.Time `json:"createdAt"`
}

func (AssetTag) TableName() string {
	return "asset_tags"
}
