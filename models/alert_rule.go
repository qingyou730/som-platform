package models

import (
	"encoding/json"
	"time"

	"gorm.io/gorm"
)

// AlertRule represents a Prometheus alert rule stored in database
type AlertRule struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(255);not null" json:"name"`
	Expr        string         `gorm:"type:text;not null" json:"expr"` // PromQL expression
	ForDuration *string        `gorm:"type:varchar(20)" json:"forDuration"` // Optional, NULL means immediate trigger
	Severity    string         `gorm:"type:varchar(20);not null" json:"severity"` // critical/warning/info
	Labels      StringArray    `gorm:"type:json" json:"labels"`         // JSON object storage
	Annotations StringArray    `gorm:"type:json" json:"annotations"`     // JSON object storage
	Description string         `gorm:"type:text" json:"description"`
	Enabled     bool           `gorm:"default:true" json:"enabled"`
	Env         string        `gorm:"type:varchar(50);not null;index" json:"env"` // production/staging/dev
	CreatedBy   uint           `gorm:"not null" json:"createdBy"`
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

// TableName returns the table name for AlertRule
func (AlertRule) TableName() string {
	return "alert_rules"
}

// LabelsMap returns Labels as map[string]string
func (a *AlertRule) LabelsMap() map[string]string {
	if len(a.Labels) == 0 {
		return make(map[string]string)
	}
	bytes, err := json.Marshal(a.Labels)
	if err != nil {
		return make(map[string]string)
	}
	var result map[string]string
	if err := json.Unmarshal(bytes, &result); err != nil {
		return make(map[string]string)
	}
	return result
}

// AnnotationsMap returns Annotations as map[string]string
func (a *AlertRule) AnnotationsMap() map[string]string {
	if len(a.Annotations) == 0 {
		return make(map[string]string)
	}
	bytes, err := json.Marshal(a.Annotations)
	if err != nil {
		return make(map[string]string)
	}
	var result map[string]string
	if err := json.Unmarshal(bytes, &result); err != nil {
		return make(map[string]string)
	}
	return result
}

// LabelsString returns Labels as JSON string for frontend display (Key=Value pairs)
func (a *AlertRule) LabelsString() string {
	m := a.LabelsMap()
	if len(m) == 0 {
		return ""
	}
	pairs := make([]string, 0, len(m))
	for k, v := range m {
		pairs = append(pairs, k+"="+v)
	}
	return joinStrings(pairs, ", ")
}

// AnnotationsString returns Annotations as JSON string for frontend display (Key=Value pairs)
func (a *AlertRule) AnnotationsString() string {
	m := a.AnnotationsMap()
	if len(m) == 0 {
		return ""
	}
	pairs := make([]string, 0, len(m))
	for k, v := range m {
		pairs = append(pairs, k+"="+v)
	}
	return joinStrings(pairs, ", ")
}

// joinStrings joins strings with separator
func joinStrings(strs []string, sep string) string {
	if len(strs) == 0 {
		return ""
	}
	result := strs[0]
	for i := 1; i < len(strs); i++ {
		result += sep + strs[i]
	}
	return result
}
