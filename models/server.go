package models

import (
	"time"

	"gorm.io/gorm"
)

type Server struct {
	ID        uint           `gorm:"primaryKey" json:"id"`
	Hostname  string         `gorm:"type:varchar(255);not null" json:"hostname"`
	IP        string         `gorm:"type:varchar(45);not null;index" json:"ip"`
	Status    string         `gorm:"type:enum('online','offline','maintenance');default:'offline'" json:"status"`
	IDC       string         `gorm:"type:varchar(100)" json:"idc"`
	CPUCores  int            `json:"cpuCores"`
	MemoryGB  int            `json:"memoryGb"`
	DiskGB    int            `json:"diskGb"`
	OS        string         `gorm:"type:varchar(100)" json:"os"`
	Tags      StringArray    `gorm:"type:json" json:"tags"`
	Services  []Service      `gorm:"foreignKey:ServerID" json:"services,omitempty"`
	CreatedAt time.Time      `json:"createdAt"`
	UpdatedAt time.Time      `json:"updatedAt"`
	DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Server) TableName() string {
	return "servers"
}

func (s *Server) TagsSlice() []string {
	if s.Tags == nil {
		return []string{}
	}
	return s.Tags
}
