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
	Labels      string `gorm:"type:json" json:"labels"`         // JSON object storage (key=value pairs)
	Annotations string `gorm:"type:json" json:"annotations"`     // JSON object storage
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
	if a.Labels == "" {
		return make(map[string]string)
	}
	var result map[string]string
	if err := json.Unmarshal([]byte(a.Labels), &result); err != nil {
		return make(map[string]string)
	}
	return result
}

// AnnotationsMap returns Annotations as map[string]string
func (a *AlertRule) AnnotationsMap() map[string]string {
	if a.Annotations == "" {
		return make(map[string]string)
	}
	var result map[string]string
	if err := json.Unmarshal([]byte(a.Annotations), &result); err != nil {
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

// MarshalJSON custom marshaler to convert Labels and Annotations from JSON strings to objects
func (a AlertRule) MarshalJSON() ([]byte, error) {
	type Alias AlertRule
	labelsMap := make(map[string]string)
	if a.Labels != "" {
		json.Unmarshal([]byte(a.Labels), &labelsMap)
	}
	annotationsMap := make(map[string]string)
	if a.Annotations != "" {
		json.Unmarshal([]byte(a.Annotations), &annotationsMap)
	}
	return json.Marshal(&struct {
		Labels      map[string]string `json:"labels"`
		Annotations map[string]string `json:"annotations"`
		*Alias
	}{
		Labels:      labelsMap,
		Annotations: annotationsMap,
		Alias:       (*Alias)(&a),
	})
}
