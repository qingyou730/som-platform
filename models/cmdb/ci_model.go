package cmdb

import (
	"time"

	"gorm.io/gorm"
)

// CIModel defines a configuration item model (e.g. server, application, database)
// BlueKing CMDB equivalent: bk_Obj
type CIModel struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"size:128;uniqueIndex;not null" json:"name"`     // e.g. server, application
	DisplayName string         `gorm:"size:128;not null" json:"displayName"`          // e.g. 服务器, 应用服务
	Description string         `gorm:"size:512" json:"description"`
	Icon        string         `gorm:"size:64" json:"icon"`
	IsBuiltin   bool           `json:"isBuiltin"`                                      // built-in models cannot be deleted
	Creator     string         `gorm:"size:64" json:"creator"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (CIModel) TableName() string { return "cmdb_models" }

// CIAttribute defines a dynamic attribute for a CIModel
// BlueKing CMDB equivalent: model attribute definition
type CIAttribute struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	ModelID      uint      `gorm:"index;not null" json:"modelId"`
	Name         string    `gorm:"size:128;not null" json:"name"`         // field name: cpu_cores
	DisplayName  string    `gorm:"size:128;not null" json:"displayName"`  // display label: CPU核心数
	FieldType    string    `gorm:"size:32;not null" json:"fieldType"`     // string/int/float/bool/date/enum/textarea/json
	IsRequired   bool      `json:"isRequired"`
	IsUnique     bool      `json:"isUnique"`
	IsSearchable bool      `json:"isSearchable"`
	DefaultVal   string    `gorm:"size:255" json:"defaultVal"`
	EnumValues   JSONMap   `gorm:"type:json" json:"enumValues"`           // {"options":["dev","staging","prod"]}
	SortOrder    int       `json:"sortOrder"`
	IsSystem     bool      `json:"isSystem"`                               // system field, cannot be deleted
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

func (CIAttribute) TableName() string { return "cmdb_attributes" }

// CIRelationType defines allowed relation types between CI instances
type CIRelationType struct {
	ID          uint   `gorm:"primaryKey" json:"id"`
	Name        string `gorm:"size:64;uniqueIndex;not null" json:"name"`   // runs_on / depends_on / connects_to
	DisplayName string `gorm:"size:64;not null" json:"displayName"`        // 运行于 / 依赖 / 连接到
	SrcModelID  *uint  `gorm:"index" json:"srcModelId"`                    // nil = any model
	DstModelID  *uint  `gorm:"index" json:"dstModelId"`                    // nil = any model
	SrcLabel    string `gorm:"size:64" json:"srcLabel"`                    // reverse label: 被依赖
	DstLabel    string `gorm:"size:64" json:"dstLabel"`                    // forward label: 依赖
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

func (CIRelationType) TableName() string { return "cmdb_relation_types" }
