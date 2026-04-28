package models

import (
	"time"

	"gorm.io/gorm"
)

// AnnouncementPriority constants
const (
	AnnouncementPriorityNormal = "normal"
	AnnouncementPriorityHigh   = "high"
	AnnouncementPriorityUrgent = "urgent"
)

type Announcement struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Title     string         `gorm:"type:varchar(255);not null" json:"title"`
	Content   string         `gorm:"type:text;not null" json:"content"`
	Priority  string         `gorm:"type:enum('normal','high','urgent');default:'normal'" json:"priority"`
	IsPinned  bool           `gorm:"default:false" json:"isPinned"`
	StartTime *time.Time     `json:"startTime"`
	ExpiredAt *time.Time     `json:"expiredAt"`
	CreatedBy uint           `gorm:"not null" json:"createdBy"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"` // Soft delete
}

func (Announcement) TableName() string {
	return "announcements"
}
