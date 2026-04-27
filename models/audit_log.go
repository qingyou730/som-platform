package models

import "time"

type AuditLog struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	UserID      uint      `gorm:"index;not null" json:"userId"`
	User        User      `gorm:"foreignKey:UserID" json:"user"`
	Action      string    `gorm:"type:varchar(10);not null" json:"action"`
	Target      string    `gorm:"type:varchar(255);not null" json:"target"`
	RequestBody string    `gorm:"type:text" json:"requestBody,omitempty"`
	Status      int       `gorm:"not null" json:"status"`
	Duration    int64     `json:"duration"`
	CreatedAt   time.Time `json:"createdAt"`
}
