package models

import (
	"database/sql/driver"
	"encoding/json"
	"errors"
	"log"
	"time"

	"gorm.io/gorm"
)

// ExecutionStatus represents the status of an execution
type ExecutionStatus string

const (
	ExecutionStatusPending   ExecutionStatus = "pending"
	ExecutionStatusRunning   ExecutionStatus = "running"
	ExecutionStatusSuccess   ExecutionStatus = "success"
	ExecutionStatusFailed    ExecutionStatus = "failed"
	ExecutionStatusPartial   ExecutionStatus = "partial"
	ExecutionStatusCancelled ExecutionStatus = "cancelled"
)

// IntArray is a custom type for JSON array of integers (host IDs)
type IntArray []uint

func (a IntArray) Value() (driver.Value, error) {
	if a == nil {
		return "[]", nil
	}
	return json.Marshal(a)
}

func (a *IntArray) Scan(value interface{}) error {
	if value == nil {
		*a = []uint{}
		return nil
	}
	bytes, ok := value.([]byte)
	if !ok {
		return errors.New("failed to scan IntArray")
	}
	return json.Unmarshal(bytes, a)
}

// Execution represents a script execution request
type Execution struct {
	ID            uint            `gorm:"primaryKey" json:"id"`
	ExecutionID   string          `gorm:"type:varchar(32);uniqueIndex;not null" json:"executionId"`
	ScriptID      uint            `gorm:"not null" json:"scriptId"`
	Hosts         IntArray        `gorm:"type:json;not null" json:"hosts"`
	Status        ExecutionStatus `gorm:"type:enum('pending','running','success','failed','partial','cancelled');default:'pending'" json:"status"`
	Mode          string          `gorm:"type:varchar(20);default:'serial'" json:"mode"`
	CreatedBy     uint            `gorm:"not null" json:"createdBy"`
	CreatedAt     time.Time       `json:"createdAt"`
	StartedAt     *time.Time      `json:"startedAt,omitempty"`
	FinishedAt    *time.Time      `json:"finishedAt,omitempty"`
	OutputSummary string          `gorm:"type:text" json:"outputSummary,omitempty"`
	Script        *Script         `gorm:"foreignKey:ScriptID" json:"script,omitempty"`
	DeletedAt     gorm.DeletedAt  `gorm:"index" json:"-"`
}

func (Execution) TableName() string {
	return "executions"
}

// ExecutionResponse is the API response type
type ExecutionResponse struct {
	ID            uint            `json:"id"`
	ExecutionID   string          `json:"executionId"`
	ScriptID      uint            `json:"scriptId"`
	ScriptName    string          `json:"scriptName,omitempty"`
	Hosts         []uint          `json:"hosts"`
	HostNames     []string        `json:"hostNames,omitempty"`
	Status        ExecutionStatus `json:"status"`
	Mode          string          `json:"mode"`
	CreatedBy     uint            `json:"createdBy"`
	CreatedAt     time.Time       `json:"createdAt"`
	StartedAt     *time.Time      `json:"startedAt,omitempty"`
	FinishedAt    *time.Time      `json:"finishedAt,omitempty"`
	OutputSummary string          `json:"outputSummary,omitempty"`
}

// WithHostNames populates HostNames by looking up host IDs from the database
func (e *ExecutionResponse) WithHostNames(db *gorm.DB) error {
	log.Printf("[DEBUG] WithHostNames: executionID=%s, Hosts=%v (type=%T)", e.ExecutionID, e.Hosts, e.Hosts)
	if len(e.Hosts) == 0 {
		e.HostNames = []string{}
		return nil
	}
	log.Printf("[DEBUG] WithHostNames: querying hosts with IDs: %v", e.Hosts)
	var hosts []Host
	if err := db.Where("id IN ?", e.Hosts).Find(&hosts).Error; err != nil {
		log.Printf("[ERROR] WithHostNames: query failed: %v", err)
		return err
	}
	log.Printf("[DEBUG] WithHostNames: found %d hosts: %+v", len(hosts), hosts)
	// Preserve order matching Hosts array
	nameMap := make(map[uint]string)
	for _, h := range hosts {
		nameMap[h.ID] = h.Name
	}
	e.HostNames = make([]string, len(e.Hosts))
	for i, hid := range e.Hosts {
		if name, ok := nameMap[hid]; ok {
			e.HostNames[i] = name
		} else {
			log.Printf("[WARN] WithHostNames: host ID %d not found in nameMap", hid)
			e.HostNames[i] = ""
		}
	}
	log.Printf("[DEBUG] WithHostNames: result HostNames=%v", e.HostNames)
	return nil
}

// ToResponse converts Execution to ExecutionResponse
func (e *Execution) ToResponse() ExecutionResponse {
	hosts := []uint{}
	if e.Hosts != nil {
		hosts = e.Hosts
	}
	scriptName := ""
	if e.Script != nil {
		scriptName = e.Script.Name
	}
	return ExecutionResponse{
		ID:            e.ID,
		ExecutionID:   e.ExecutionID,
		ScriptID:      e.ScriptID,
		ScriptName:    scriptName,
		Hosts:         hosts,
		Status:        e.Status,
		Mode:          e.Mode,
		CreatedBy:     e.CreatedBy,
		CreatedAt:     e.CreatedAt,
		StartedAt:     e.StartedAt,
		FinishedAt:    e.FinishedAt,
		OutputSummary: e.OutputSummary,
	}
}

// HostExecution represents the execution result on a single host
type HostExecution struct {
	ID            uint            `gorm:"primaryKey" json:"id"`
	ExecutionID   string          `gorm:"type:varchar(32);not null;index" json:"executionId"`
	HostID        uint            `gorm:"not null" json:"hostId"`
	HostName      string          `gorm:"type:varchar(255)" json:"hostName,omitempty"`
	Status        ExecutionStatus `gorm:"type:enum('pending','running','success','failed','cancelled');default:'pending'" json:"status"`
	Output        string          `gorm:"type:text" json:"output,omitempty"`
	ErrorMsg      string          `gorm:"type:text" json:"errorMsg,omitempty"`
	StartedAt     *time.Time      `json:"startedAt,omitempty"`
	FinishedAt    *time.Time      `json:"finishedAt,omitempty"`
	ExitCode      int             `json:"exitCode,omitempty"`
	CreatedAt     time.Time       `json:"createdAt"`
}

func (HostExecution) TableName() string {
	return "host_executions"
}

// HostExecutionResponse is the API response type
type HostExecutionResponse struct {
	ID          uint            `json:"id"`
	ExecutionID string          `json:"executionId"`
	HostID      uint            `json:"hostId"`
	HostName    string          `json:"hostName,omitempty"`
	Status      ExecutionStatus `json:"status"`
	Output      string          `json:"output,omitempty"`
	ErrorMsg    string          `json:"errorMsg,omitempty"`
	StartedAt   *time.Time      `json:"startedAt,omitempty"`
	FinishedAt  *time.Time      `json:"finishedAt,omitempty"`
	ExitCode    int             `json:"exitCode,omitempty"`
}

// ToResponse converts HostExecution to HostExecutionResponse
func (h *HostExecution) ToResponse() HostExecutionResponse {
	return HostExecutionResponse{
		ID:          h.ID,
		ExecutionID: h.ExecutionID,
		HostID:      h.HostID,
		HostName:    h.HostName,
		Status:      h.Status,
		Output:      h.Output,
		ErrorMsg:    h.ErrorMsg,
		StartedAt:   h.StartedAt,
		FinishedAt:  h.FinishedAt,
		ExitCode:    h.ExitCode,
	}
}
