package cmdb

import (
	"time"

	"gorm.io/gorm"
)

// CIInstance is a generic configuration item instance with dynamic attributes in JSON
// BlueKing CMDB equivalent: configuration instance
type CIInstance struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	ModelID   uint           `gorm:"index;not null" json:"modelId"`
	Name      string         `gorm:"size:255;not null;index" json:"name"`        // instance name (hostname, app name...)
	Status    string         `gorm:"size:32;default:'normal'" json:"status"`     // normal / maintenance / offline / unknown
	Labels    JSONMap        `gorm:"type:json" json:"labels"`                    // key-value tags
	Attrs     JSONMap        `gorm:"type:json" json:"attrs"`                     // dynamic attribute values per CIAttribute
	BelongsTo string         `gorm:"size:128;index" json:"belongsTo"`            // business line
	Creator   string         `gorm:"size:64" json:"creator"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (CIInstance) TableName() string { return "cmdb_instances" }

// CIRelation defines a relation between two CI instances
type CIRelation struct {
	ID             uint      `gorm:"primaryKey" json:"id"`
	RelationTypeID uint      `gorm:"index;not null" json:"relationTypeId"`
	SrcInstanceID  uint      `gorm:"index;not null" json:"srcInstanceId"`
	DstInstanceID  uint      `gorm:"index;not null" json:"dstInstanceId"`
	Direction      string    `gorm:"size:16;default:'directed'" json:"direction"` // directed / bidirectional
	Meta           JSONMap   `gorm:"type:json" json:"meta"`                       // relation metadata (port, protocol...)
	CreatedAt      time.Time `json:"createdAt"`
}

func (CIRelation) TableName() string { return "cmdb_relations" }
