package cmdb

import (
	"time"

	"gorm.io/gorm"
)

// BizTopology represents a node in the business topology tree
// Structure: business → app → module/cluster (parent-child tree)
// BlueKing CMDB equivalent: business topology
type BizTopology struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	ParentID    *uint          `gorm:"index" json:"parentId"`              // nil = root node
	Name        string         `gorm:"size:128;not null" json:"name"`
	Level       string         `gorm:"size:32;not null" json:"level"`     // business / app / module / cluster
	Description string         `gorm:"size:512" json:"description"`
	SortOrder   int            `json:"sortOrder"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (BizTopology) TableName() string { return "cmdb_biz_topologies" }

// CIInstanceTopology binds a CI instance to a business topology node (M:N)
// An instance can belong to multiple topology nodes
type CIInstanceTopology struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	InstanceID  uint      `gorm:"uniqueIndex:idx_inst_topo;not null" json:"instanceId"`
	TopologyID  uint      `gorm:"uniqueIndex:idx_inst_topo;not null" json:"topologyId"`
	CreatedAt   time.Time `json:"createdAt"`
}

func (CIInstanceTopology) TableName() string { return "cmdb_instance_topologies" }
