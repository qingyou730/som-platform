package models

import (
	"encoding/json"
	"time"

	"gorm.io/gorm"
)

// StringArray is a custom type for JSON array in MySQL
type StringArray []string

func (s *StringArray) Scan(value interface{}) error {
	if value == nil {
		*s = []string{}
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		return nil
	}
	return json.Unmarshal(bytes, s)
}

func (s StringArray) Value() (interface{}, error) {
	if s == nil {
		return "[]", nil
	}
	return json.Marshal(s)
}

// StringMap is a custom type for JSON object (key=value pairs) in MySQL
type StringMap map[string]string

func (s *StringMap) Scan(value interface{}) error {
	if value == nil {
		*s = make(map[string]string)
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		*s = make(map[string]string)
		return nil
	}
	return json.Unmarshal(bytes, s)
}

func (s StringMap) Value() (interface{}, error) {
	if s == nil {
		return "{}", nil
	}
	return json.Marshal(s)
}

type Alert struct {
	ID             uint           `gorm:"primaryKey" json:"id"`
	Name           string         `gorm:"type:varchar(255);not null" json:"name"`
	Status         string         `gorm:"type:enum('firing','acknowledged','resolved');default:'firing'" json:"status"`
	Severity       string         `gorm:"type:varchar(20)" json:"severity"`
	Labels         StringArray    `gorm:"type:json" json:"labels"`
	Annotations    StringArray    `gorm:"type:json" json:"annotations"`
	StartsAt       time.Time      `json:"startsAt"`
	AcknowledgedBy *uint          `json:"acknowledgedBy"`
	AcknowledgedAt *time.Time     `json:"acknowledgedAt"`
	ResolvedAt     *time.Time     `json:"resolvedAt"`
	Fingerprint    string         `gorm:"type:varchar(255);index" json:"fingerprint"`
	CreatedAt      time.Time      `json:"createdAt"`
	UpdatedAt      time.Time      `json:"updatedAt"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Alert) TableName() string {
	return "alerts"
}

func (a *Alert) LabelsMap() map[string]string {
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

func (a *Alert) AnnotationsMap() map[string]string {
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
