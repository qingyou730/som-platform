package models

import (
	"time"

	"gorm.io/gorm"
)

type Menu struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Name      string         `gorm:"type:varchar(100);not null" json:"name"`
	Path      string         `gorm:"type:varchar(255)" json:"path"`
	Icon      string         `gorm:"type:varchar(100)" json:"icon"`
	ParentID  uint           `gorm:"default:0;index" json:"parentId"`
	SortOrder int            `gorm:"default:0" json:"sortOrder"`
	IsActive  bool           `gorm:"default:true" json:"isActive"`
	Children  []Menu         `gorm:"-" json:"children,omitempty"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
