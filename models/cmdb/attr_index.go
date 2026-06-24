package cmdb

import (
	"time"
)

// CIInstanceAttrIndex provides fast search for CI instance attribute values
// Populated by syncing attrs marked as IsSearchable from CIInstance
type CIInstanceAttrIndex struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	InstanceID  uint      `gorm:"index:idx_attr_search;not null" json:"instanceId"`
	AttrName    string    `gorm:"size:64;index:idx_attr_search;not null" json:"attrName"`
	AttrValue   string    `gorm:"size:255;index;not null" json:"attrValue"`
	CreatedAt   time.Time `json:"createdAt"`
}

func (CIInstanceAttrIndex) TableName() string { return "cmdb_attr_index" }
