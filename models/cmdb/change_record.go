package cmdb

import (
	"time"
)

// ChangeRecord records an operation on CMDB resources for audit trail
// BlueKing CMDB equivalent: operation audit log
type ChangeRecord struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	Operator   string    `gorm:"size:64;not null;index" json:"operator"`
	Action     string    `gorm:"size:32;not null;index" json:"action"`      // create / update / delete / relate / import
	TargetType string    `gorm:"size:32;not null;index" json:"targetType"`  // model / instance / relation / topology
	TargetID   string    `gorm:"size:64" json:"targetId"`
	TargetName string    `gorm:"size:255" json:"targetName"`
	Detail     JSONMap   `gorm:"type:json" json:"detail"`
	CreatedAt  time.Time `json:"createdAt"`
}

func (ChangeRecord) TableName() string { return "cmdb_change_records" }

// ChangeRecordItem stores per-field before/after values for detailed diff display
type ChangeRecordItem struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	ChangeID  uint      `gorm:"index;not null" json:"changeId"`
	FieldName string    `gorm:"size:128;not null" json:"fieldName"`
	OldValue  string    `gorm:"type:text" json:"oldValue"`
	NewValue  string    `gorm:"type:text" json:"newValue"`
	CreatedAt time.Time `json:"createdAt"`
}

func (ChangeRecordItem) TableName() string { return "cmdb_change_record_items" }
