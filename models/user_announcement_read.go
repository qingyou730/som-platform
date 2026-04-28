package models

import (
	"time"
)

// UserAnnouncementRead tracks which users have read/closed which announcements
// Per-user read tracking via independent association table
// Uses composite primaryKey (user_id, announcement_id)
// with ON DUPLICATE KEY UPDATE for idempotent MarkAsRead
type UserAnnouncementRead struct {
	UserID         uint      `gorm:"primaryKey" json:"userId"`
	AnnouncementID uint      `gorm:"primaryKey" json:"announcementId"`
	ReadAt         time.Time `json:"readAt"`
}

func (UserAnnouncementRead) TableName() string {
	return "user_announcement_reads"
}
