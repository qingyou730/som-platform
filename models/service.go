package models

import (
	"encoding/json"
	"time"

	"gorm.io/gorm"
)

type Service struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Name      string         `gorm:"type:varchar(255);not null" json:"name"`
	Type      string         `gorm:"type:enum('web','database','cache','queue','storage','other');not null" json:"type"`
	Port      int            `json:"port"`
	Status    string         `gorm:"type:enum('running','stopped','warning','unknown');default:'unknown'" json:"status"`
	Version   string         `gorm:"type:varchar(50)" json:"version"`
	ServerID  *uint          `gorm:"index" json:"serverId"`
	Server    *Server        `json:"server,omitempty"`
	Tags      StringArray    `gorm:"type:json" json:"tags"`
	Metadata  StringArray    `gorm:"type:json" json:"metadata"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Service) TableName() string {
	return "services"
}

func (s *Service) TagsSlice() []string {
	if s.Tags == nil {
		return []string{}
	}
	return s.Tags
}

func (s *Service) MetadataMap() map[string]interface{} {
	if len(s.Metadata) == 0 {
		return make(map[string]interface{})
	}
	bytes, err := json.Marshal(s.Metadata)
	if err != nil {
		return make(map[string]interface{})
	}
	var result map[string]interface{}
	if err := json.Unmarshal(bytes, &result); err != nil {
		return make(map[string]interface{})
	}
	return result
}
