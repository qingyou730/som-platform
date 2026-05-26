package services

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"time"

	"som-platform/models"

	"github.com/sony/sonyflake"
	"gorm.io/gorm"
)

// parseNodeConfig parses node configuration from map to struct
func parseNodeConfig[T any](configData map[string]interface{}) (T, error) {
	var config T
	data, err := json.Marshal(configData)
	if err != nil {
		return config, err
	}
	if err := json.Unmarshal(data, &config); err != nil {
		return config, err
	}
	return config, nil
}

// WorkflowExecutionService handles workflow execution logic
type WorkflowExecutionService struct {
	db       *gorm.DB
	sshExec  *SSHExecutor
	snowflake *sonyflake.Sonyflake
}

// NewWorkflowExecutionService creates a new WorkflowExecutionService
func NewWorkflowExecutionService(db *gorm.DB, sshExec *SSHExecutor, snowflake *sonyflake.Sonyflake) *WorkflowExecutionService {
	return &WorkflowExecutionService{
		db:       db,
		sshExec:  sshExec,
		snowflake: snowflake,
	}
}

// ShellScriptConfig represents the configuration for a shell script node
type ShellScriptConfig struct {
	ScriptID uint   `json:"scriptId"`
	HostID   uint   `json:"hostId"`
}

// LogCallback is a callback function for streaming logs via SSE
type LogCallback func(logType string, content string, exitCode *int)

// CreateExecution creates an execution record and returns its ID
func (s *WorkflowExecutionService) CreateExecution(workflowID uint, userID uint) (uint, error) {
	execution := &models.WorkflowExecution{
		WorkflowID: workflowID,
		Status:     models.WorkflowExecutionStatusRunning,
		CreatedBy:  userID,
	}
	if err := s.db.Create(execution).Error; err != nil {
		return 0, fmt.Errorf("failed to create execution record: %w", err)
	}
	return execution.ID, nil
}

// ExecuteWorkflow loads a workflow and executes its nodes in topological order
// The executionID is pre-created by the caller (controller) to avoid orphaned records.
func (s *WorkflowExecutionService) ExecuteWorkflow(ctx context.Context, workflowID uint, executionID uint, userID uint, onLog LogCallback) error {
	// Load workflow with nodes and edges
	var workflow models.Workflow
	if err := s.db.Preload("Nodes").Preload("Edges").First(&workflow, workflowID).Error; err != nil {
		s.updateExecutionStatus(executionID, models.WorkflowExecutionStatusFailed, fmt.Sprintf("failed to load workflow: %v", err))
		s.AppendLog(executionID, 0, "[WORKFLOW ERROR]", fmt.Sprintf("Failed to load workflow: %v", err), "error", -1)
		return fmt.Errorf("failed to load workflow: %w", err)
	}

	// Use the pre-created execution record
	execution := &models.WorkflowExecution{}
	if err := s.db.First(execution, executionID).Error; err != nil {
		return fmt.Errorf("failed to find execution record %d: %w", executionID, err)
	}
	execution.WorkflowID = workflowID
	execution.ExecType = "full_chain"
	execution.CreatedBy = userID

	// Update current node to first node
	now := time.Now()
	execution.StartedAt = &now
	if len(workflow.Nodes) > 0 {
		execution.CurrentNodeID = &workflow.Nodes[0].ID
	}
	s.db.Save(execution)

	// Record workflow start log
	s.AppendLog(execution.ID, 0, "[WORKFLOW]", "Workflow execution started", "info", -1)

	// Topological sort for execution order
	order, err := s.topologicalSort(workflow.Nodes, workflow.Edges)
	if err != nil {
		s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, fmt.Sprintf(" topological sort failed: %v", err))
		s.AppendLog(execution.ID, 0, "[WORKFLOW ERROR]", fmt.Sprintf("Topological sort failed: %v", err), "error", -1)
		return err
	}

	// Build node map for quick lookup
	nodeMap := make(map[uint]models.WorkflowNode)
	for _, node := range workflow.Nodes {
		nodeMap[node.ID] = node
	}

	// Execute nodes serially
	var lastResult string
	for _, nodeID := range order {
		// Check context cancellation
		select {
		case <-ctx.Done():
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, "execution cancelled")
			s.AppendLog(execution.ID, 0, "[WORKFLOW ERROR]", "Execution cancelled", "error", -1)
			return ctx.Err()
		default:
		}

		node := nodeMap[nodeID]
		execution.CurrentNodeID = &node.ID
		s.db.Save(execution)


		// Create node execution record
		nodeExec, err := s.CreateNodeExecution(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID))
		if err != nil {
			lastResult = fmt.Sprintf("failed to create node execution record: %v", err)
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, lastResult)
			return fmt.Errorf(lastResult)
		}

		// Create wrapper callback that both streams (onLog) and persists (AppendLog)
		nodeLogCallback := func(logType string, content string, exitCode *int) {
			onLog(logType, content, exitCode)
			var exitCodeVal int = -1
			if exitCode != nil {
				exitCodeVal = *exitCode
			}
			s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID), content, logType, exitCodeVal)
		}

		result, err := s.executeNode(ctx, &node, nodeLogCallback)
		if err != nil {
			s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusFailed, nil, err.Error())
			lastResult = fmt.Sprintf("node %d failed: %v", node.ID, err)
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, lastResult)
			return fmt.Errorf(lastResult)
		}

		s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusSuccess, nil, "")
		lastResult = result
	}

	// Execution completed successfully
	s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusCompleted, lastResult)
	return nil
}

// topologicalSort performs topological sort on workflow nodes
func (s *WorkflowExecutionService) topologicalSort(nodes []models.WorkflowNode, edges []models.WorkflowEdge) ([]uint, error) {
	if len(nodes) == 0 {
		return []uint{}, nil
	}

	// Build adjacency list and in-degree map
	adj := make(map[uint][]uint)
	inDegree := make(map[uint]int)

	// Initialize all nodes
	for _, node := range nodes {
		adj[node.ID] = []uint{}
		inDegree[node.ID] = 0
	}

	// Process edges
	for _, edge := range edges {
		adj[edge.SourceNodeID] = append(adj[edge.SourceNodeID], edge.TargetNodeID)
		inDegree[edge.TargetNodeID]++
	}

	// Find all nodes with no incoming edges
	var queue []uint
	for nodeID, degree := range inDegree {
		if degree == 0 {
			queue = append(queue, nodeID)
		}
	}

	// Sort queue for deterministic order
	sort.Slice(queue, func(i, j int) bool { return queue[i] < queue[j] })

	var result []uint
	for len(queue) > 0 {
		// Pop from front
		nodeID := queue[0]
		queue = queue[1:]
		result = append(result, nodeID)

		// Process neighbors
		neighbors := adj[nodeID]
		sort.Slice(neighbors, func(i, j int) bool { return neighbors[i] < neighbors[j] })

		for _, neighbor := range neighbors {
			inDegree[neighbor]--
			if inDegree[neighbor] == 0 {
				queue = append(queue, neighbor)
			}
		}
	}

	// Check for cycles
	if len(result) != len(nodes) {
		return nil, fmt.Errorf("cycle detected in workflow graph")
	}

	return result, nil
}

// executeNode executes a single workflow node
func (s *WorkflowExecutionService) executeNode(ctx context.Context, node *models.WorkflowNode, onLog LogCallback) (string, error) {
	var configData map[string]interface{}
	if err := json.Unmarshal([]byte(node.Data), &configData); err != nil {
		onLog("error", fmt.Sprintf("failed to parse node config: %v", err), nil)
		return "", fmt.Errorf("failed to parse node config: %w", err)
	}

	switch node.NodeType {
	case "shellScript":
		return s.executeShellScriptNode(ctx, node, configData, onLog)
	default:
		onLog("error", fmt.Sprintf("unknown node type: %s", node.NodeType), nil)
		return "", fmt.Errorf("unknown node type: %s", node.NodeType)
	}
}

// executeShellScriptNode executes a shell script node using SSH
func (s *WorkflowExecutionService) executeShellScriptNode(ctx context.Context, node *models.WorkflowNode, configData map[string]interface{}, onLog LogCallback) (string, error) {
	config, err := parseNodeConfig[ShellScriptConfig](configData)
	if err != nil {
		onLog("error", fmt.Sprintf("failed to parse shell script config: %v", err), nil)
		return "", fmt.Errorf("failed to parse shell script config: %w", err)
	}

	// Validate required fields
	if config.ScriptID == 0 {
		onLog("error", "Shell script node is missing scriptId in configuration", nil)
		return "", fmt.Errorf("shell script node is missing scriptId")
	}
	if config.HostID == 0 {
		onLog("error", "Shell script node is missing hostId in configuration", nil)
		return "", fmt.Errorf("shell script node is missing hostId")
	}

	// Load script
	var script models.Script
	if err := s.db.First(&script, config.ScriptID).Error; err != nil {
		onLog("error", fmt.Sprintf("failed to load script (ID=%d): %v", config.ScriptID, err), nil)
		return "", fmt.Errorf("failed to load script: %w", err)
	}

	// Load host
	var host models.Host
	if err := s.db.First(&host, config.HostID).Error; err != nil {
		onLog("error", fmt.Sprintf("failed to load host (ID=%d): %v", config.HostID, err), nil)
		return "", fmt.Errorf("failed to load host: %w", err)
	}

	onLog("info", fmt.Sprintf("Executing script '%s' on host '%s'", script.Name, host.Name), nil)

	// Execute via SSH
	output, exitCode, err := s.sshExec.ExecuteScriptOnHost(ctx, &host, &script)
	if err != nil {
		onLog("error", fmt.Sprintf("SSH execution error: %v", err), nil)
		return "", err
	}

	if exitCode != 0 {
		onLog("stderr", output, &exitCode)
		return "", fmt.Errorf("script exited with code %d", exitCode)
	}

	onLog("stdout", output, &exitCode)
	return output, nil
}

// StreamLogsSSE streams execution logs via Server-Sent Events
func (s *WorkflowExecutionService) StreamLogsSSE(ctx context.Context, executionID uint, logChan <-chan models.WorkflowExecutionLog) {
	// This would be called by the controller to stream logs
	// The actual SSE streaming is handled in the controller using gin.Context
}

// GetExecution retrieves a workflow execution by ID
func (s *WorkflowExecutionService) GetExecution(executionID uint) (*models.WorkflowExecution, error) {
	var execution models.WorkflowExecution
	if err := s.db.Preload("Workflow").Preload("Logs").First(&execution, executionID).Error; err != nil {
		return nil, err
	}
	return &execution, nil
}

// ListExecutions returns all executions for a workflow
func (s *WorkflowExecutionService) ListExecutions(workflowID uint, execType string) ([]models.WorkflowExecution, error) {
	var executions []models.WorkflowExecution
	query := s.db.Model(&models.WorkflowExecution{})
	if workflowID > 0 {
		query = query.Where("workflow_id = ?", workflowID)
	}
	if execType != "" {
		query = query.Where("exec_type = ?", execType)
	}
	if err := query.Preload("Workflow").Order("created_at DESC").Find(&executions).Error; err != nil {
		return nil, err
	}
	return executions, nil
}

// updateExecutionStatus updates the execution status and result
func (s *WorkflowExecutionService) updateExecutionStatus(executionID uint, status models.WorkflowExecutionStatus, result string) {
	updates := map[string]interface{}{
		"status": status,
		"result": result,
	}
	now := time.Now()
	if status == models.WorkflowExecutionStatusRunning {
		updates["started_at"] = &now
	}
	if status == models.WorkflowExecutionStatusCompleted || status == models.WorkflowExecutionStatusFailed {
		updates["completed_at"] = &now
	}
	s.db.Model(&models.WorkflowExecution{}).Where("id = ?", executionID).Updates(updates)
}

// UpdateExecutionStatus updates the execution status and result (exported for use by controllers)
func (s *WorkflowExecutionService) UpdateExecutionStatus(executionID uint, status models.WorkflowExecutionStatus, result string) {
	s.updateExecutionStatus(executionID, status, result)
}

// AppendLog appends a log entry to the execution (exported for use by controllers)
func (s *WorkflowExecutionService) AppendLog(executionID uint, nodeID uint, nodeName string, content string, logType string, exitCode int) {
	logEntry := models.WorkflowExecutionLog{
		ExecutionID: executionID,
		NodeID:      nodeID,
		NodeName:    nodeName,
		LogContent:  content,
		LogType:     logType,
		Timestamp:   time.Now(),
	}
	if exitCode >= 0 {
		logEntry.ExitCode = &exitCode
	}
	s.db.Create(&logEntry)
}

// GetNodeExecutionsByExecution returns all node executions for a workflow execution
func (s *WorkflowExecutionService) GetNodeExecutionsByExecution(executionID uint) ([]models.WorkflowNodeExecution, error) {
	var nodeExecs []models.WorkflowNodeExecution
	if err := s.db.Where("execution_id = ?", executionID).Order("created_at ASC").Find(&nodeExecs).Error; err != nil {
		return nil, err
	}
	return nodeExecs, nil
}

// CreateNodeExecution creates a new node execution record
func (s *WorkflowExecutionService) CreateNodeExecution(executionID uint, nodeID uint, nodeName string) (*models.WorkflowNodeExecution, error) {
	now := time.Now()
	nodeExec := &models.WorkflowNodeExecution{
		ExecutionID: executionID,
		NodeID:      nodeID,
		NodeName:    nodeName,
		Status:      models.WorkflowNodeExecutionStatusRunning,
		StartedAt:   &now,
	}
	if err := s.db.Create(nodeExec).Error; err != nil {
		return nil, err
	}
	return nodeExec, nil
}

// UpdateNodeExecutionStatus updates the status of a node execution
func (s *WorkflowExecutionService) UpdateNodeExecutionStatus(nodeExecID uint, status models.WorkflowNodeExecutionStatus, exitCode *int, errorMsg string) error {
	updates := map[string]interface{}{
		"status": status,
	}
	now := time.Now()
	if status == models.WorkflowNodeExecutionStatusSuccess || status == models.WorkflowNodeExecutionStatusFailed {
		updates["completed_at"] = &now
	}
	if exitCode != nil {
		updates["exit_code"] = exitCode
	}
	if errorMsg != "" {
		updates["error_message"] = errorMsg
	}
	return s.db.Model(&models.WorkflowNodeExecution{}).Where("id = ?", nodeExecID).Updates(updates).Error
}

// GetNodeExecutionLogs retrieves all logs for a specific node execution
func (s *WorkflowExecutionService) GetNodeExecutionLogs(executionID uint, nodeID uint) ([]models.WorkflowExecutionLog, error) {
	var logs []models.WorkflowExecutionLog
	if err := s.db.Where("execution_id = ? AND node_id = ?", executionID, nodeID).Order("timestamp ASC").Find(&logs).Error; err != nil {
		return nil, err
	}
	return logs, nil
}

// GetNodeHistoricalLogs retrieves all historical logs for a specific node across all executions
func (s *WorkflowExecutionService) GetNodeHistoricalLogs(nodeID uint) ([]models.WorkflowExecutionLog, error) {
	var logs []models.WorkflowExecutionLog
	if err := s.db.Where("node_id = ?", nodeID).Order("timestamp DESC").Find(&logs).Error; err != nil {
		return nil, err
	}
	return logs, nil
}

// ExecuteSingleNode executes a single workflow node by ID
func (s *WorkflowExecutionService) ExecuteSingleNode(nodeID uint, userID uint) (uint, error) {
	// Load node to get its workflow ID
	var node models.WorkflowNode
	if err := s.db.First(&node, nodeID).Error; err != nil {
		return 0, fmt.Errorf("failed to load node: %w", err)
	}

	// Create execution record
	execution := &models.WorkflowExecution{
		WorkflowID: node.WorkflowID,
		Status:     models.WorkflowExecutionStatusRunning,
		ExecType:   "single_node",
		CreatedBy:  userID,
	}
	if err := s.db.Create(execution).Error; err != nil {
		return 0, fmt.Errorf("failed to create execution record: %w", err)
	}

	// Update current node
	now := time.Now()
	execution.StartedAt = &now
	execution.CurrentNodeID = &node.ID
	s.db.Save(execution)

	// Record node start log
	s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID), "Single node execution started", "info", -1)

	// Execute asynchronously
	go func() {
		ctx := context.Background()

		// Create node execution record
		nodeExec, err := s.CreateNodeExecution(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID))
		if err != nil {
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, fmt.Sprintf("failed to create node execution record: %v", err))
			return
		}

		// Create wrapper callback
		nodeLogCallback := func(logType string, content string, exitCode *int) {
			var exitCodeVal int = -1
			if exitCode != nil {
				exitCodeVal = *exitCode
			}
			s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID), content, logType, exitCodeVal)
		}

		result, err := s.executeNode(ctx, &node, nodeLogCallback)
		if err != nil {
			s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusFailed, nil, err.Error())
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, fmt.Sprintf("node %d failed: %v", node.ID, err))
			s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID), fmt.Sprintf("Node execution failed: %v", err), "error", -1)
			return
		}

		s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusSuccess, nil, "")
		s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusCompleted, result)
		s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID), fmt.Sprintf("Node execution completed: %s", result), "info", 0)
	}()

	return execution.ID, nil
}

// GetWorkflowByID retrieves a workflow by ID
func (s *WorkflowExecutionService) GetWorkflowByID(id uint) (*models.Workflow, error) {
	var workflow models.Workflow
	if err := s.db.First(&workflow, id).Error; err != nil {
		return nil, err
	}
	return &workflow, nil
}

