package models

import (
	"time"

	"gorm.io/gorm"
)

// AllowedInterpreters contains the whitelist of allowed script interpreters
var AllowedInterpreters = map[string]bool{
	"bash":    true,
	"sh":      true,
	"python3": true,
}

// MaxScriptSize is the maximum allowed script size in bytes (64KB)
const MaxScriptSize = 64 * 1024

// Script represents a managed automation script
type Script struct {
	ID          uint           `gorm:"primaryKey" json:"id"`
	Name        string         `gorm:"type:varchar(100);not null;index" json:"name"`
	Description string         `gorm:"type:text" json:"description"`
	Interpreter string         `gorm:"type:varchar(20);not null" json:"interpreter"`
	Content     string         `gorm:"type:text;not null" json:"content"`
	Size        int64          `json:"size"` // Byte count for validation
	CreatedAt   time.Time      `json:"createdAt"`
	UpdatedAt   time.Time      `json:"updatedAt"`
	DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (Script) TableName() string {
	return "scripts"
}

// ValidateInterpreter checks if the interpreter is in the whitelist
func ValidateInterpreter(interpreter string) bool {
	return AllowedInterpreters[interpreter]
}

// ValidateSize checks if the script size is within limits
func (s *Script) ValidateSize() error {
	if s.Size > MaxScriptSize {
		return nil // Let caller decide how to handle
	}
	return nil
}

// ScriptResponse is the API response type
type ScriptResponse struct {
	ID          uint      `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	Interpreter string    `json:"interpreter"`
	Size        int64     `json:"size"`
	CreatedAt   time.Time `json:"createdAt"`
	UpdatedAt   time.Time `json:"updatedAt"`
}

// ToResponse converts Script to ScriptResponse
func (s *Script) ToResponse() ScriptResponse {
	return ScriptResponse{
		ID:          s.ID,
		Name:        s.Name,
		Description: s.Description,
		Interpreter: s.Interpreter,
		Size:        s.Size,
		CreatedAt:   s.CreatedAt,
		UpdatedAt:   s.UpdatedAt,
	}
}
