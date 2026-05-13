package services

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"sync"
	"time"

	"som-platform/models"

	"github.com/redis/go-redis/v9"
	"github.com/sony/sonyflake"
	"gorm.io/gorm"
)

const (
	executionQueueKey = "execution:queue"
)

// ExecutionTask represents a task in the Redis queue
type ExecutionTask struct {
	ExecutionID string `json:"execution_id"`
	ScriptID    uint   `json:"script_id"`
	HostIDs     []uint `json:"host_ids"`
	UserID      uint   `json:"user_id"`
	Mode        string `json:"mode"`
}

type ExecutionService struct {
	db         *gorm.DB
	redis      *redis.Client
	node       *sonyflake.Sonyflake
	cancelFunc map[string]context.CancelFunc // executionID -> cancel function
	mu         sync.RWMutex
}

func NewExecutionService(db *gorm.DB, redisClient *redis.Client, snowflakeNode *sonyflake.Sonyflake) *ExecutionService {
	return &ExecutionService{
		db:         db,
		redis:      redisClient,
		node:       snowflakeNode,
		cancelFunc: make(map[string]context.CancelFunc),
	}
}

// SubmitExecution creates a new execution request and enqueues it for async processing
// Returns executionID immediately (202 pattern per D-03)
func (s *ExecutionService) SubmitExecution(scriptID uint, hostIDs []uint, userID uint, mode string) (string, error) {
	log.Printf("[DEBUG] SubmitExecution called: scriptID=%d, hostIDs=%v, userID=%d, mode=%s", scriptID, hostIDs, userID, mode)

	// Generate Snowflake ID (D-02)
	id, err := s.node.NextID()
	if err != nil {
		log.Printf("[ERROR] SubmitExecution: failed to generate Snowflake ID: %v", err)
		return "", fmt.Errorf("failed to generate execution ID: %w", err)
	}
	executionID := fmt.Sprintf("%d", id)
	log.Printf("[DEBUG] SubmitExecution: generated executionID=%s", executionID)

	// Create execution record with pending status (D-06)
	execution := &models.Execution{
		ExecutionID: executionID,
		ScriptID:    scriptID,
		Hosts:       hostIDs,
		Status:      models.ExecutionStatusPending,
		Mode:        mode,
		CreatedBy:   userID,
	}

	log.Printf("[DEBUG] SubmitExecution: about to create execution record: %+v", execution)
	createResult := s.db.Create(execution)
	if createResult.Error != nil {
		log.Printf("[ERROR] SubmitExecution: failed to create execution record: %v", createResult.Error)
		return "", fmt.Errorf("failed to create execution record: %w", createResult.Error)
	}
	log.Printf("[DEBUG] SubmitExecution: execution record created successfully, id=%d, executionID=%s", execution.ID, execution.ExecutionID)

	// Create HostExecution records for each host
	for _, hostID := range hostIDs {
		// Look up host name for the HostExecution record
		hostName := ""
		var host models.Host
		if err := s.db.Select("name").First(&host, hostID).Error; err == nil {
			hostName = host.Name
		}

		he := &models.HostExecution{
			ExecutionID: executionID,
			HostID:      hostID,
			HostName:    hostName,
			Status:      models.ExecutionStatusPending,
		}
		if err := s.db.Create(he).Error; err != nil {
			log.Printf("[ERROR] SubmitExecution: failed to create host execution record for hostID=%d: %v", hostID, err)
			return "", fmt.Errorf("failed to create host execution record: %w", err)
		}
		log.Printf("[DEBUG] SubmitExecution: host execution record created for hostID=%d, hostName=%s", hostID, hostName)
	}

	// Enqueue task to Redis (D-04)
	task := ExecutionTask{
		ExecutionID: executionID,
		ScriptID:    scriptID,
		HostIDs:     hostIDs,
		UserID:      userID,
		Mode:        mode,
	}

	payload, err := json.Marshal(task)
	if err != nil {
		log.Printf("[ERROR] SubmitExecution: failed to marshal task: %v", err)
		return "", fmt.Errorf("failed to marshal task: %w", err)
	}

	lpushErr := s.redis.LPush(context.Background(), executionQueueKey, payload).Err()
	if lpushErr != nil {
		// Rollback execution record on queue failure
		log.Printf("[ERROR] SubmitExecution: Redis LPush failed: %v, rolling back", lpushErr)
		s.db.Delete(execution)
		return "", fmt.Errorf("failed to enqueue task: %w", lpushErr)
	}
	log.Printf("[DEBUG] SubmitExecution: Redis LPush successful, returning executionID=%s", executionID)

	return executionID, nil
}

// GetExecution retrieves an execution by its executionID
func (s *ExecutionService) GetExecution(executionID string) (*models.Execution, error) {
	var execution models.Execution
	if err := s.db.Preload("Script").Where("execution_id = ?", executionID).First(&execution).Error; err != nil {
		return nil, err
	}
	return &execution, nil
}

// ListExecutions returns all executions (paginated)
func (s *ExecutionService) ListExecutions(page, pageSize int) ([]models.Execution, int64, error) {
	var executions []models.Execution
	var total int64

	query := s.db.Model(&models.Execution{})
	query.Count(&total)

	offset := (page - 1) * pageSize
	if err := query.Preload("Script").Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&executions).Error; err != nil {
		return nil, 0, err
	}
	return executions, total, nil
}

// ListExecutionResponses returns all executions as responses with host names (paginated)
func (s *ExecutionService) ListExecutionResponses(page, pageSize int) ([]models.ExecutionResponse, int64, error) {
	executions, total, err := s.ListExecutions(page, pageSize)
	if err != nil {
		return nil, 0, err
	}

	responses := make([]models.ExecutionResponse, len(executions))
	for i, exec := range executions {
		resp := exec.ToResponse()
		if err := resp.WithHostNames(s.db); err != nil {
			return nil, 0, err
		}
		responses[i] = resp
	}
	return responses, total, nil
}

// ListExecutionsFiltered returns executions matching the given filter (paginated)
func (s *ExecutionService) ListExecutionsFiltered(filters models.ExecutionFilter, page, pageSize int) ([]models.Execution, int64, error) {
	var executions []models.Execution
	var total int64

	query := s.db.Model(&models.Execution{})

	// Time range filter
	if !filters.RangeStart.IsZero() {
		query = query.Where("created_at >= ?", filters.RangeStart)
	}
	if !filters.RangeEnd.IsZero() {
		query = query.Where("created_at <= ?", filters.RangeEnd)
	}

	// Status filter (with validation)
	if len(filters.Statuses) > 0 {
		validStatuses := map[string]bool{
			string(models.ExecutionStatusPending):   true,
			string(models.ExecutionStatusRunning):   true,
			string(models.ExecutionStatusSuccess):   true,
			string(models.ExecutionStatusFailed):  true,
			string(models.ExecutionStatusPartial):   true,
			string(models.ExecutionStatusCancelled): true,
		}
		var valid []string
		for _, s := range filters.Statuses {
			if validStatuses[s] {
				valid = append(valid, s)
			}
		}
		if len(valid) > 0 {
			query = query.Where("status IN ?", valid)
		}
	}

	// Script ID filter
	if len(filters.ScriptIDs) > 0 {
		query = query.Where("script_id IN ?", filters.ScriptIDs)
	}

	// Host ID filter (JSON array containment) - OR logic
	// hosts column stores JSON array like [1,2,3], need to search for string "2" not integer 2
	if len(filters.HostIDs) > 0 {
		for i, hostID := range filters.HostIDs {
			hostIDStr := fmt.Sprintf("%d", hostID)
			if i == 0 {
				query = query.Where("JSON_CONTAINS(hosts, ?)", hostIDStr)
			} else {
				query = query.Or("JSON_CONTAINS(hosts, ?)", hostIDStr)
			}
		}
	}

	query.Count(&total)

	offset := (page - 1) * pageSize
	if err := query.Preload("Script").Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&executions).Error; err != nil {
		return nil, 0, err
	}
	return executions, total, nil
}

// ListExecutionResponsesFiltered returns executions as responses with host names (paginated, N+1 fixed)
func (s *ExecutionService) ListExecutionResponsesFiltered(filters models.ExecutionFilter, page, pageSize int) ([]models.ExecutionResponse, int64, error) {
	executions, total, err := s.ListExecutionsFiltered(filters, page, pageSize)
	if err != nil {
		return nil, 0, err
	}

	// Batch query all hosts for all executions (fix N+1)
	hostIDSet := make(map[uint]struct{})
	for _, exec := range executions {
		for _, hid := range exec.Hosts {
			hostIDSet[hid] = struct{}{}
		}
	}
	hostNameMap := make(map[uint]string)
	if len(hostIDSet) > 0 {
		hostIDs := make([]uint, 0, len(hostIDSet))
		for hid := range hostIDSet {
			hostIDs = append(hostIDs, hid)
		}
		var hosts []models.Host
		if err := s.db.Where("id IN ?", hostIDs).Find(&hosts).Error; err != nil {
			return nil, 0, err
		}
		for _, h := range hosts {
			hostNameMap[h.ID] = h.Name
		}
	}

	responses := make([]models.ExecutionResponse, len(executions))
	for i, exec := range executions {
		resp := exec.ToResponse()
		resp.HostNames = make([]string, len(resp.Hosts))
		for j, hid := range resp.Hosts {
			if name, ok := hostNameMap[hid]; ok {
				resp.HostNames[j] = name
			} else {
				resp.HostNames[j] = ""
			}
		}
		responses[i] = resp
	}
	return responses, total, nil
}

// GetHostExecutions returns all host executions for an execution
func (s *ExecutionService) GetHostExecutions(executionID string) ([]models.HostExecution, error) {
	var hostExecutions []models.HostExecution
	if err := s.db.Where("execution_id = ?", executionID).Order("host_id ASC").Find(&hostExecutions).Error; err != nil {
		return nil, err
	}
	// Backfill host names for any records missing them
	for i := range hostExecutions {
		if hostExecutions[i].HostName == "" {
			var host models.Host
			if err := s.db.Select("name").First(&host, hostExecutions[i].HostID).Error; err == nil {
				hostExecutions[i].HostName = host.Name
			}
		}
	}
	return hostExecutions, nil
}

// CancelExecution attempts to cancel a running execution (D-05, EXEC-07)
func (s *ExecutionService) CancelExecution(executionID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	// Check if execution exists and is cancellable
	execution, err := s.GetExecution(executionID)
	if err != nil {
		return errors.New("execution not found")
	}

	if execution.Status != models.ExecutionStatusPending && execution.Status != models.ExecutionStatusRunning {
		return errors.New("execution cannot be cancelled in current state")
	}

	// If there's a cancel function registered, call it
	if cancel, ok := s.cancelFunc[executionID]; ok {
		cancel()
		delete(s.cancelFunc, executionID)
	}

	// Update status to cancelled
	now := time.Now()
	return s.db.Model(execution).Updates(map[string]interface{}{
		"status":      models.ExecutionStatusCancelled,
		"finished_at": &now,
	}).Error
}

// RegisterCancelFunc registers a cancel function for an execution
func (s *ExecutionService) RegisterCancelFunc(executionID string, cancel context.CancelFunc) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.cancelFunc[executionID] = cancel
}

// UpdateExecutionStatus updates the main execution status (D-06)
func (s *ExecutionService) UpdateExecutionStatus(executionID string, status models.ExecutionStatus, outputSummary string) error {
	updates := map[string]interface{}{
		"status": status,
	}
	if outputSummary != "" {
		updates["output_summary"] = outputSummary
	}
	if status == models.ExecutionStatusRunning {
		now := time.Now()
		updates["started_at"] = &now
	}
	if status == models.ExecutionStatusSuccess || status == models.ExecutionStatusFailed || status == models.ExecutionStatusPartial || status == models.ExecutionStatusCancelled {
		now := time.Now()
		updates["finished_at"] = &now
	}
	return s.db.Model(&models.Execution{}).Where("execution_id = ?", executionID).Updates(updates).Error
}

// UpdateHostExecutionStatus updates a host execution record
func (s *ExecutionService) UpdateHostExecutionStatus(executionID string, hostID uint, status models.ExecutionStatus, output string, errorMsg string, exitCode int) error {
	updates := map[string]interface{}{
		"status": status,
	}
	if output != "" {
		updates["output"] = output
	}
	if errorMsg != "" {
		updates["error_msg"] = errorMsg
	}
	if exitCode != 0 {
		updates["exit_code"] = exitCode
	}
	now := time.Now()
	if status == models.ExecutionStatusRunning {
		updates["started_at"] = &now
	}
	if status == models.ExecutionStatusSuccess || status == models.ExecutionStatusFailed || status == models.ExecutionStatusCancelled {
		updates["finished_at"] = &now
	}
	return s.db.Model(&models.HostExecution{}).Where("execution_id = ? AND host_id = ?", executionID, hostID).Updates(updates).Error
}
