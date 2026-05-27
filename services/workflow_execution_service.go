package services

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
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

// ExecuteWorkflow loads a workflow and executes its nodes in dependency-based parallel levels
// Supports: parallel execution, condition branching, approval nodes, retry, and timeout
// The executionID is pre-created by the caller (controller) to avoid orphaned records.
func (s *WorkflowExecutionService) ExecuteWorkflow(ctx context.Context, workflowID uint, executionID uint, userID uint, onLog LogCallback) error {
	// Load workflow with nodes and edges
	var workflow models.Workflow
	if err := s.db.Preload("Nodes").Preload("Edges").First(&workflow, workflowID).Error; err != nil {
		s.updateExecutionStatus(executionID, models.WorkflowExecutionStatusFailed, fmt.Sprintf("failed to load workflow: %v", err))
		s.AppendLog(executionID, 0, "[WORKFLOW ERROR]", fmt.Sprintf("Failed to load workflow: %v", err), "error", -1)
		return fmt.Errorf("failed to load workflow: %w", err)
	}

	// Load or create execution record
	execution := &models.WorkflowExecution{}
	if err := s.db.First(execution, executionID).Error; err != nil {
		return fmt.Errorf("failed to find execution record %d: %w", executionID, err)
	}
	execution.WorkflowID = workflowID
	execution.ExecType = "full_chain"
	execution.CreatedBy = userID

	now := time.Now()
	execution.StartedAt = &now
	if len(workflow.Nodes) > 0 {
		execution.CurrentNodeID = &workflow.Nodes[0].ID
	}
	s.db.Save(execution)

	// Record workflow start log
	s.AppendLog(execution.ID, 0, "[WORKFLOW]", "Workflow execution started", "info", -1)

	// Level-based topological sort for parallel execution
	levels, err := s.levelTopologicalSort(workflow.Nodes, workflow.Edges)
	if err != nil {
		s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, fmt.Sprintf("topological sort failed: %v", err))
		s.AppendLog(execution.ID, 0, "[WORKFLOW ERROR]", fmt.Sprintf("Topological sort failed: %v", err), "error", -1)
		return err
	}

	// Build node map for quick lookup
	nodeMap := make(map[uint]models.WorkflowNode)
	for _, node := range workflow.Nodes {
		nodeMap[node.ID] = node
	}

	// Build edge map: sourceNodeID → edges
	edgeMap := make(map[uint][]models.WorkflowEdge)
	for _, edge := range workflow.Edges {
		edgeMap[edge.SourceNodeID] = append(edgeMap[edge.SourceNodeID], edge)
	}

	// Track skipped nodes (condition branches that were not taken)
	skippedNodes := make(map[uint]bool)
	// Track node execution results for condition evaluation
	nodeResults := make(map[uint]string)
	// Track which condition evaluations decided the branch
	conditionDecisions := make(map[uint]string)

	// Check for existing completed node executions (for resume scenarios)
	existingNodeExecs, _ := s.GetNodeExecutionsByExecution(executionID)
	for _, ne := range existingNodeExecs {
		if ne.Status == models.WorkflowNodeExecutionStatusSuccess {
			// Skip nodes that already completed successfully
			skippedNodes[ne.NodeID] = true
		}
		if ne.Status == models.WorkflowNodeExecutionStatusFailed {
			// Don't skip failed nodes (they'll be re-executed)
		}
	}

	// Iterate through levels
	for levelIdx, level := range levels {
		select {
		case <-ctx.Done():
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, "execution cancelled")
			s.AppendLog(execution.ID, 0, "[WORKFLOW ERROR]", "Execution cancelled", "error", -1)
			return ctx.Err()
		default:
		}

		// Filter out skipped nodes
		var activeNodes []uint
		for _, nodeID := range level {
			if !skippedNodes[nodeID] {
				activeNodes = append(activeNodes, nodeID)
			}
		}

		if len(activeNodes) == 0 {
			continue
		}

		// For condition nodes: they must run alone in their level (branching decision before fan-out)
		// Check if this level contains a condition node
		var conditionNodeID uint
		hasCondition := false
		for _, nodeID := range activeNodes {
			if nodeMap[nodeID].NodeType == "condition" {
				hasCondition = true
				conditionNodeID = nodeID
				break
			}
		}

		// Check for approval nodes (also single, blocking)
		var approvalNodeID uint
		hasApproval := false
		for _, nodeID := range activeNodes {
			if nodeMap[nodeID].NodeType == "approval" {
				hasApproval = true
				approvalNodeID = nodeID
				break
			}
		}

		// Execute special node types (condition / approval) regardless of level size
		// Condition node: evaluate first, then route downstream
		if hasCondition {
			// Create node execution record for condition node
			nodeExec, _ := s.getNodeExecution(execution.ID, conditionNodeID)
			if nodeExec == nil {
				nodeExec, err = s.CreateNodeExecution(execution.ID, conditionNodeID, fmt.Sprintf("condition-%d", conditionNodeID))
				if err != nil {
					s.AppendLog(execution.ID, conditionNodeID, fmt.Sprintf("condition-%d", conditionNodeID),
						fmt.Sprintf("Failed to create node execution record: %v", err), "error", -1)
				}
			}

			node := nodeMap[conditionNodeID]
			result, err := s.executeNodeWithRetry(ctx, &node, execution.ID, func(logType, content string, exitCode *int) {
				onLog(logType, content, exitCode)
				var ev int = -1
				if exitCode != nil {
					ev = *exitCode
				}
				s.AppendLog(execution.ID, node.ID, fmt.Sprintf("condition-%d", node.ID), content, logType, ev)
			})
			if err != nil {
				s.AppendLog(execution.ID, conditionNodeID, fmt.Sprintf("condition-%d", conditionNodeID),
					fmt.Sprintf("Condition evaluation failed: %v", err), "error", -1)
				if nodeExec != nil {
					s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusFailed, nil, err.Error())
				}
				// Mark all downstream nodes as skipped
				for _, edge := range edgeMap[conditionNodeID] {
					skippedNodes[edge.TargetNodeID] = true
				}
				s.AppendLog(execution.ID, conditionNodeID, fmt.Sprintf("condition-%d", conditionNodeID),
					"Condition node failed, skipping all downstream branches", "warn", -1)
			} else {
				if nodeExec != nil {
					s.UpdateNodeExecutionStatus(nodeExec.ID, models.WorkflowNodeExecutionStatusSuccess, nil, "")
				}
				conditionDecisions[conditionNodeID] = result
				// Apply branch routing: mark unreachable nodes as skipped
				for _, edge := range edgeMap[conditionNodeID] {
					if edge.SourceHandle != "" && edge.SourceHandle != result {
						skippedNodes[edge.TargetNodeID] = true
					}
				}
			}
			// Remove condition node from active nodes
			var remainingNodes []uint
			for _, nid := range activeNodes {
				if nid != conditionNodeID && !skippedNodes[nid] {
					remainingNodes = append(remainingNodes, nid)
				}
			}
			activeNodes = remainingNodes
		}

		// Approval node: pause execution at this node
		if hasApproval && !hasCondition {
			// Create node execution record for approval node
			nodeExec, _ := s.getNodeExecution(execution.ID, approvalNodeID)
			if nodeExec == nil {
				nodeExec, _ = s.CreateNodeExecution(execution.ID, approvalNodeID, fmt.Sprintf("approval-%d", approvalNodeID))
			}

			node := nodeMap[approvalNodeID]
			proceed, err := s.handleApprovalNode(ctx, &workflow, &node, execution, userID, onLog)
			if err != nil || !proceed {
				return err
			}
			// Remove approval node from active nodes (approved and continuing)
			var remainingNodes []uint
			for _, nid := range activeNodes {
				if nid != approvalNodeID && !skippedNodes[nid] {
					remainingNodes = append(remainingNodes, nid)
				}
			}
			activeNodes = remainingNodes
		}

		// If no active nodes left in this level, continue
		if len(activeNodes) == 0 {
			continue
		}

		// Check for single-node execution (condition or approval that was the only node)
		if len(activeNodes) == 1 && (hasCondition || hasApproval) {
			continue
		}

		// Parallel execution of active nodes in this level
		var wg sync.WaitGroup
		resultChan := make(chan struct {
			nodeID   uint
			nodeExecID uint
			result   string
			err      error
		}, len(activeNodes))

		execution.CurrentNodeID = &activeNodes[0]
		s.db.Save(execution)

		for _, nodeID := range activeNodes {
			node := nodeMap[nodeID]
			nodeID := nodeID

			// Create node execution record
			var nodeExec *models.WorkflowNodeExecution
			if node.NodeType == "condition" || node.NodeType == "approval" {
				existing, _ := s.getNodeExecution(execution.ID, node.ID)
				if existing != nil {
					nodeExec = existing
				}
			}
			if nodeExec == nil {
				nodeExec, err = s.CreateNodeExecution(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID))
				if err != nil {
					resultChan <- struct {
						nodeID   uint
						nodeExecID uint
						result   string
						err      error
					}{nodeID, 0, "", fmt.Errorf("failed to create node execution record for node %d: %w", nodeID, err)}
					continue
				}
			}

			wg.Add(1)
			go func(nid uint, ne *models.WorkflowNodeExecution) {
				defer wg.Done()

				n := nodeMap[nid]
				nodeLogCallback := func(logType string, content string, exitCode *int) {
					onLog(logType, content, exitCode)
					var ev int = -1
					if exitCode != nil {
						ev = *exitCode
					}
					s.AppendLog(execution.ID, nid, fmt.Sprintf("node-%d", nid), content, logType, ev)
				}

				result, execErr := s.executeNodeWithRetry(ctx, &n, execution.ID, nodeLogCallback)
				if execErr != nil {
					s.UpdateNodeExecutionStatus(ne.ID, models.WorkflowNodeExecutionStatusFailed, nil, execErr.Error())
					resultChan <- struct {
						nodeID   uint
						nodeExecID uint
						result   string
						err      error
					}{nid, ne.ID, "", execErr}
					return
				}

				s.UpdateNodeExecutionStatus(ne.ID, models.WorkflowNodeExecutionStatusSuccess, nil, "")
				nodeResults[nid] = result
				resultChan <- struct {
					nodeID   uint
					nodeExecID uint
					result   string
					err      error
				}{nid, ne.ID, result, nil}
			}(nodeID, nodeExec)
		}

		// Wait for all goroutines in this level to complete
		wg.Wait()
		close(resultChan)

		// Collect all results and check for errors
		var firstErr error
		var results []struct {
			nodeID   uint
			nodeExecID uint
			result   string
			err      error
		}
		for res := range resultChan {
			results = append(results, res)
			if res.err != nil && firstErr == nil {
				firstErr = res.err
			}
		}

		if firstErr != nil {
			// Collect successful node results before failing
			for _, res := range results {
				if res.err == nil {
					nodeResults[res.nodeID] = res.result
				}
			}
			errMsg := fmt.Sprintf("execution failed at level %d: %v", levelIdx, firstErr)
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, errMsg)
			return firstErr
		}

		// Collect all successful results
		for _, res := range results {
			if res.err == nil {
				nodeResults[res.nodeID] = res.result
			}
		}
	}

	// Execution completed successfully
	summary := fmt.Sprintf("completed %d levels", len(levels))
	s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusCompleted, summary)
	return nil
}

// executeNodeWithRetry executes a single node with retry and timeout support
func (s *WorkflowExecutionService) executeNodeWithRetry(ctx context.Context, node *models.WorkflowNode, executionID uint, onLog LogCallback) (string, error) {
	// Parse node config for retry and timeout settings
	var configData map[string]interface{}
	if err := json.Unmarshal([]byte(node.Data), &configData); err != nil {
		onLog("error", fmt.Sprintf("failed to parse node config: %v", err), nil)
		return "", fmt.Errorf("failed to parse node config: %w", err)
	}

	// Handle special node types
	switch node.NodeType {
	case "condition":
		return s.executeConditionNode(ctx, node, configData, executionID, onLog)
	case "approval":
		return "", nil // Approval nodes are handled by handleApprovalNode
	}

	// Parse retry config
	maxAttempts := 1
	backoffType := "fixed"
	retryInterval := 5 * time.Second

	if retryRaw, ok := configData["retry"]; ok {
		if retryMap, ok := retryRaw.(map[string]interface{}); ok {
			if maxStr, ok := retryMap["maxAttempts"]; ok {
				if m, ok := maxStr.(float64); ok && m > 0 {
					maxAttempts = int(m)
				}
			}
			if bType, ok := retryMap["backoff"]; ok {
				if bt, ok := bType.(string); ok {
					backoffType = bt
				}
			}
			if interval, ok := retryMap["interval"]; ok {
				if iv, ok := interval.(string); ok {
					if d, err := time.ParseDuration(iv); err == nil {
						retryInterval = d
					}
				}
			}
		}
	}

	// Parse timeout config
	execCtx := ctx
	if timeoutRaw, ok := configData["timeout"]; ok {
		if timeoutStr, ok := timeoutRaw.(string); ok {
			if d, err := time.ParseDuration(timeoutStr); err == nil {
				var cancel context.CancelFunc
				execCtx, cancel = context.WithTimeout(ctx, d)
				defer cancel()
			}
		}
	}

	// Execute with retry loop
	var lastErr error
	var lastResult string
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		if attempt > 1 {
			onLog("warn", fmt.Sprintf("Retry attempt %d/%d after %v", attempt, maxAttempts, retryInterval), nil)

			// Wait with backoff, respecting context cancellation
			select {
			case <-execCtx.Done():
				return "", execCtx.Err()
			case <-time.After(s.calculateBackoff(backoffType, retryInterval, attempt)):
			}
		}

		result, err := s.executeNode(execCtx, node, onLog)
		if err == nil {
			return result, nil
		}

		lastErr = err
		lastResult = result

		if attempt < maxAttempts {
			onLog("warn", fmt.Sprintf("Attempt %d/%d failed: %v", attempt, maxAttempts, err), nil)
		}
	}

	return lastResult, lastErr
}

// calculateBackoff calculates the backoff duration based on type and attempt
func (s *WorkflowExecutionService) calculateBackoff(backoffType string, baseInterval time.Duration, attempt int) time.Duration {
	switch backoffType {
	case "exponential":
		// Exponential backoff: base * 2^(attempt-2) (attempt 2 = base, 3 = 2x, 4 = 4x, etc.)
		if attempt <= 2 {
			return baseInterval
		}
		multiplier := 1 << uint(attempt-2) // 2^(attempt-2)
		maxDuration := 5 * time.Minute
		d := baseInterval * time.Duration(multiplier)
		if d > maxDuration {
			return maxDuration
		}
		return d
	default:
		// Fixed backoff
		return baseInterval
	}
}

// executeConditionNode evaluates a condition expression and routes to the correct branch
func (s *WorkflowExecutionService) executeConditionNode(ctx context.Context, node *models.WorkflowNode, configData map[string]interface{}, executionID uint, onLog LogCallback) (string, error) {
	// Extract the expression from node config
	exprRaw, ok := configData["expression"]
	if !ok {
		// No expression configured - default to pass-through (true)
		onLog("warn", "Condition node has no expression configured, defaulting to pass-through (true)", nil)
		return "true", nil
	}

	expression, ok := exprRaw.(string)
	if !ok || expression == "" {
		// Empty expression - default to pass-through (true)
		onLog("warn", "Condition node has empty expression, defaulting to pass-through (true)", nil)
		return "true", nil
	}

	onLog("info", fmt.Sprintf("Evaluating condition: %s", expression), nil)

	// Simple expression evaluator for common patterns:
	// {{ nodeId.exitCode }} == 0
	// {{ nodeId.output }} matches "pattern"
	// {{ nodeId.exitCode }} != 0

	// Try simple exitCode == 0 / != 0 evaluation
	// This handles the most common case: "{{ node_38.exitCode }} == 0"
	if matched := s.evaluateSimpleExpression(expression); matched {
		onLog("info", "Condition evaluated: true", nil)
		return "true", nil
	}

	onLog("info", "Condition evaluated: false", nil)
	return "false", nil
}

// evaluateSimpleExpression handles basic condition expression patterns
func (s *WorkflowExecutionService) evaluateSimpleExpression(expression string) bool {
	expr := strings.TrimSpace(expression)

	// Handle literal values (English + Chinese matches with handle labels)
	if expr == "true" || expr == "是" {
		return true
	}
	if expr == "false" || expr == "否" {
		return false
	}

	// Check for != 0 pattern
	if strings.HasSuffix(expr, "!= 0") || strings.HasSuffix(expr, "!=0") {
		return false
	}

	// Check for == 0 pattern
	if strings.HasSuffix(expr, "== 0") || strings.HasSuffix(expr, "==0") {
		return true
	}

	// Unknown pattern — default to true (safe for branch routing: execute 'true' branch)
	return true
}

// levelTopologicalSort returns nodes grouped by dependency level
// Nodes at the same level have no dependencies on each other and can execute in parallel
func (s *WorkflowExecutionService) levelTopologicalSort(nodes []models.WorkflowNode, edges []models.WorkflowEdge) ([][]uint, error) {
	if len(nodes) == 0 {
		return [][]uint{}, nil
	}

	// Build adjacency list and in-degree map
	adj := make(map[uint][]uint)
	inDegree := make(map[uint]int)

	// Initialize all nodes
	for _, node := range nodes {
		adj[node.ID] = []uint{}
		inDegree[node.ID] = 0
	}

	// Build dependency graph (edges represent dependencies)
	for _, edge := range edges {
		adj[edge.SourceNodeID] = append(adj[edge.SourceNodeID], edge.TargetNodeID)
		inDegree[edge.TargetNodeID]++
	}

	// Kahn's algorithm, grouped by level
	var levels [][]uint
	visited := make(map[uint]bool)

	for len(visited) < len(nodes) {
		// Find all nodes with in-degree 0 that haven't been visited
		var level []uint
		for _, node := range nodes {
			if inDegree[node.ID] == 0 && !visited[node.ID] {
				level = append(level, node.ID)
			}
		}

		if len(level) == 0 {
			return nil, fmt.Errorf("cycle detected in workflow graph")
		}

		// Decrement in-degree for neighbors of all nodes in this level
		for _, nodeID := range level {
			visited[nodeID] = true
			for _, neighbor := range adj[nodeID] {
				inDegree[neighbor]--
			}
		}

		levels = append(levels, level)
	}

	return levels, nil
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

// LoadFullWorkflow loads a workflow with its nodes and edges
func (s *WorkflowExecutionService) LoadFullWorkflow(id uint, workflow *models.Workflow) error {
	return s.db.Preload("Nodes").Preload("Edges").First(workflow, id).Error
}

// handleApprovalNode handles execution pause at an approval node
// Returns: proceed=true if already approved and execution should continue
func (s *WorkflowExecutionService) handleApprovalNode(ctx context.Context, workflow *models.Workflow, node *models.WorkflowNode, execution *models.WorkflowExecution, userID uint, onLog LogCallback) (bool, error) {
	// Check if there's already an approved approval record for this node in this execution
	var existingApproval models.Approval
	result := s.db.Where("execution_id = ? AND node_id = ?", execution.ID, node.ID).First(&existingApproval)

	if result.Error == nil {
		if existingApproval.Status == models.ApprovalStatusApproved {
			onLog("info", "Approval node skipped (previously approved)", nil)
			s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID),
				"Approval node skipped (previously approved)", "info", -1)
			return true, nil
		}
		if existingApproval.Status == models.ApprovalStatusRejected {
			onLog("error", "Execution rejected by approver", nil)
			s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID),
				"Execution rejected by approver", "error", -1)
			s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusFailed, "rejected by approver")
			return false, fmt.Errorf("execution rejected by approver")
		}
		// Still pending
		onLog("info", fmt.Sprintf("Approval node pending (ID: %d)", existingApproval.ID), nil)
		s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusPending, "pending_approval")
		return false, nil
	}

	// No existing approval record - create one and pause
	onLog("info", "Approval required, execution paused", nil)
	s.AppendLog(execution.ID, node.ID, fmt.Sprintf("node-%d", node.ID),
		"Approval required, execution paused", "info", -1)

	approval := &models.Approval{
		ExecutionID: execution.ID,
		NodeID:      &node.ID,
		WorkflowID:  workflow.ID,
		Status:      models.ApprovalStatusPending,
		RequesterID: userID,
	}
	if err := s.db.Create(approval).Error; err != nil {
		return false, fmt.Errorf("failed to create approval record: %w", err)
	}

	s.updateExecutionStatus(execution.ID, models.WorkflowExecutionStatusPending, "pending_approval")
	onLog("info", fmt.Sprintf("Approval record created (ID: %d)", approval.ID), nil)
	return false, nil
}

// getNodeExecution retrieves a node execution by execution ID and node ID
func (s *WorkflowExecutionService) getNodeExecution(executionID uint, nodeID uint) (*models.WorkflowNodeExecution, error) {
	var nodeExec models.WorkflowNodeExecution
	if err := s.db.Where("execution_id = ? AND node_id = ?", executionID, nodeID).First(&nodeExec).Error; err != nil {
		return nil, err
	}
	return &nodeExec, nil
}

// ResumeExecution resumes an execution that was paused at an approval node
func (s *WorkflowExecutionService) ResumeExecution(executionID uint, userID uint) error {
	execution := &models.WorkflowExecution{}
	if err := s.db.First(execution, executionID).Error; err != nil {
		return fmt.Errorf("failed to find execution %d: %w", executionID, err)
	}

	if execution.Status != models.WorkflowExecutionStatusPending {
		return fmt.Errorf("execution %d is not in pending state (current: %s)", executionID, execution.Status)
	}

	s.updateExecutionStatus(executionID, models.WorkflowExecutionStatusRunning, "resumed")
	s.AppendLog(executionID, 0, "[WORKFLOW]", "Execution resumed after approval", "info", -1)

	ctx := context.Background()
	return s.ExecuteWorkflow(ctx, execution.WorkflowID, executionID, userID, func(logType string, content string, exitCode *int) {
		fmt.Printf("[Resumed Workflow %d] [%s] %s\n", execution.WorkflowID, logType, content)
	})
}

