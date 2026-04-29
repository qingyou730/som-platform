package models

import (
	"time"
)

// UserApprovalRecord stores approval/rejection history for user registrations
// D-05: Rejection reason stored in separate approval record table
type UserApprovalRecord struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	UserID    uint           `gorm:"index;not null" json:"userId"`
	Action    string         `gorm:"type:enum('approve','reject');not null" json:"action"` // approve or reject
	Reason    string         `gorm:"type:text" json:"reason"`                              // Required for rejection (D-03)
	AdminID   uint           `gorm:"index;not null" json:"adminId"`
	Admin     User           `gorm:"foreignKey:AdminID" json:"admin"` // D-18: Preload admin info
	CreatedAt time.Time      `json:"createdAt"`
}

func (UserApprovalRecord) TableName() string {
	return "user_approval_records"
}
