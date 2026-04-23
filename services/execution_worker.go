package services

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"som-platform/models"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

const (
	maxOutputSummaryLen = 2000
)

type ExecutionWorker struct {
	db             *gorm.DB
	redis          *redis.Client
	execSvc        *ExecutionService
	hostSvc        *HostService
	scriptSvc      *ScriptService
	sshExecutor    *SSHExecutor
	pubsubSvc      *PubSubService
	maxConcurrency int // max concurrent SSH connections
	stopCh         chan struct{}
	running        bool
}

// NewExecutionWorker creates a new execution worker
func NewExecutionWorker(
	db *gorm.DB,
	redisClient *redis.Client,
	execSvc *ExecutionService,
	hostSvc *HostService,
	scriptSvc *ScriptService,
	sshExecutor *SSHExecutor,
	pubsubSvc *PubSubService,
	maxConcurrency int,
) *ExecutionWorker {
	return &ExecutionWorker{
		db:             db,
		redis:          redisClient,
		execSvc:        execSvc,
		hostSvc:        hostSvc,
		scriptSvc:      scriptSvc,
		sshExecutor:    sshExecutor,
		pubsubSvc:      pubsubSvc,
		maxConcurrency: maxConcurrency,
		stopCh:         make(chan struct{}),
	}
}

// Start begins consuming the Redis queue
func (w *ExecutionWorker) Start() {
	if w.running {
		return
	}
	w.running = true
	go w.consumeLoop()
	log.Println("Execution worker started")
}

// Stop gracefully stops the worker
func (w *ExecutionWorker) Stop() {
	if !w.running {
		return
	}
	w.running = false
	close(w.stopCh)
	log.Println("Execution worker stopped")
}

// consumeLoop continuously pops tasks from Redis queue
func (w *ExecutionWorker) consumeLoop() {
	ctx := context.Background()

	for {
		select {
		case <-w.stopCh:
			return
		default:
			// BRPOP with 5 second timeout
			result, err := w.redis.BRPop(ctx, 5*time.Second, executionQueueKey).Result()
			if err != nil {
				if err == redis.Nil {
					continue // timeout, no item
				}
				log.Printf("Redis BRPOP error: %v", err)
				continue
			}

			// BRPop returns []string{key, value}, we need the value (element 1)
			if len(result) < 2 {
				log.Printf("Invalid BRPOP result length: %d", len(result))
				continue
			}

			// Parse task
			var task ExecutionTask
			if err := json.Unmarshal([]byte(result[1]), &task); err != nil {
				log.Printf("Failed to unmarshal task: %v", err)
				continue
			}

			// Process task
			w.processTask(ctx, task)
		}
	}
}

// processTask handles a single execution task
func (w *ExecutionWorker) processTask(ctx context.Context, task ExecutionTask) {
	log.Printf("Processing execution task: %s", task.ExecutionID)

	// Update status to running
	if err := w.execSvc.UpdateExecutionStatus(task.ExecutionID, models.ExecutionStatusRunning, ""); err != nil {
		log.Printf("Failed to update execution status: %v", err)
	}

	// Get script
	script, err := w.scriptSvc.GetScript(task.ScriptID)
	if err != nil {
		w.failExecution(task.ExecutionID, fmt.Sprintf("Script not found: %v", err))
		return
	}

	// Execute based on mode
	switch task.Mode {
	case "serial":
		w.executeSerial(ctx, task, script)
	case "parallel":
		w.executeParallel(ctx, task, script)
	default:
		w.executeSerial(ctx, task, script)
	}
}

// executeSerial executes script on each host sequentially (EXEC-02)
func (w *ExecutionWorker) executeSerial(ctx context.Context, task ExecutionTask, script *models.Script) {
	successCount := 0
	failedCount := 0
	totalOutput := strings.Builder{}

	for _, hostID := range task.HostIDs {
		// Check for cancellation before each host
		select {
		case <-ctx.Done():
			w.cancelExecution(task.ExecutionID)
			return
		default:
		}

		// Get host
		host, err := w.hostSvc.GetHost(hostID)
		if err != nil {
			w.execSvc.UpdateHostExecutionStatus(task.ExecutionID, hostID, models.ExecutionStatusFailed, "", fmt.Sprintf("Host not found: %v", err), -1)
			failedCount++
			totalOutput.WriteString(fmt.Sprintf("\n[%s] Host error: %v\n", host.Hostname, err))
			continue
		}

		// Create context with cancel for this host execution
		hostCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
		defer cancel()

		// Register cancel function
		w.execSvc.RegisterCancelFunc(task.ExecutionID, cancel)

		// Update host execution to running
		w.execSvc.UpdateHostExecutionStatus(task.ExecutionID, hostID, models.ExecutionStatusRunning, "", "", 0)

		// Publish status to WebSocket
		w.publishStatus(ctx, task.ExecutionID, "running")

		// Execute script
		output, exitCode, err := w.sshExecutor.ExecuteScriptOnHost(hostCtx, host, script)

		// Publish output to WebSocket
		w.publishOutput(ctx, task.ExecutionID, hostID, host.Hostname, output, "output")

		// Process result
		if err != nil {
			if hostCtx.Err() == context.Canceled {
				w.execSvc.UpdateHostExecutionStatus(task.ExecutionID, hostID, models.ExecutionStatusCancelled, output, "Cancelled by user", exitCode)
			} else {
				w.execSvc.UpdateHostExecutionStatus(task.ExecutionID, hostID, models.ExecutionStatusFailed, output, err.Error(), exitCode)
			}
			failedCount++
		} else {
			status := models.ExecutionStatusSuccess
			if exitCode != 0 {
				status = models.ExecutionStatusFailed
			}
			w.execSvc.UpdateHostExecutionStatus(task.ExecutionID, hostID, status, output, "", exitCode)
			if exitCode == 0 {
				successCount++
			} else {
				failedCount++
			}
		}

		totalOutput.WriteString(fmt.Sprintf("\n=== Host: %s (exit %d) ===\n%s\n", host.Hostname, exitCode, truncateOutput(output, 500)))
	}

	// Determine final status (EXEC-03)
	finalStatus := w.determineFinalStatus(successCount, failedCount, len(task.HostIDs))
	outputSummary := truncateOutput(totalOutput.String(), maxOutputSummaryLen)

	// Update final execution status
	if err := w.execSvc.UpdateExecutionStatus(task.ExecutionID, finalStatus, outputSummary); err != nil {
		log.Printf("Failed to update final execution status: %v", err)
	}

	// Publish completion to WebSocket
	w.publishComplete(ctx, task.ExecutionID, string(finalStatus))

	log.Printf("Execution %s completed with status: %s (success: %d, failed: %d)", task.ExecutionID, finalStatus, successCount, failedCount)
}

// executeParallel executes script on multiple hosts concurrently using goroutine pool (EXEC-06)
func (w *ExecutionWorker) executeParallel(ctx context.Context, task ExecutionTask, script *models.Script) {
	// Use maxConcurrency from config, default to 5 if not set
	maxConcurrent := w.maxConcurrency
	if maxConcurrent <= 0 {
		maxConcurrent = 5
	}

	sem := make(chan struct{}, maxConcurrent)
	var wg sync.WaitGroup
	var mu sync.Mutex

	for _, hostID := range task.HostIDs {
		// Check for cancellation before each host
		select {
		case <-ctx.Done():
			w.cancelExecution(task.ExecutionID)
			return
		default:
		}

		wg.Add(1)
		go func(hid uint) {
			defer wg.Done()

			// Acquire semaphore
			sem <- struct{}{}
			defer func() { <-sem }()

			w.executeHostParallel(ctx, task.ExecutionID, hid, script, &mu)
		}(hostID)
	}

	wg.Wait()

	// Get final counts from DB (query after all goroutines complete)
	hostExecutions, err := w.execSvc.GetHostExecutions(task.ExecutionID)
	if err != nil {
		log.Printf("Failed to get host executions for final status: %v", err)
		return
	}

	successCount := 0
	failedCount := 0
	totalHosts := len(hostExecutions)

	for _, he := range hostExecutions {
		if he.Status == models.ExecutionStatusSuccess {
			successCount++
		} else if he.Status == models.ExecutionStatusFailed || he.Status == models.ExecutionStatusCancelled {
			failedCount++
		}
	}

	// Determine final status
	finalStatus := w.determineFinalStatus(successCount, failedCount, totalHosts)

	// Build output summary from all host executions
	outputSummary := w.buildParallelOutputSummary(hostExecutions)

	// Update final execution status
	if err := w.execSvc.UpdateExecutionStatus(task.ExecutionID, finalStatus, outputSummary); err != nil {
		log.Printf("Failed to update final execution status: %v", err)
	}

	// Publish completion to WebSocket
	w.publishComplete(ctx, task.ExecutionID, string(finalStatus))

	log.Printf("Execution %s completed (parallel) with status: %s (success: %d, failed: %d)", task.ExecutionID, finalStatus, successCount, failedCount)
}

// executeHostParallel executes script on a single host in parallel mode
func (w *ExecutionWorker) executeHostParallel(ctx context.Context, executionID string, hostID uint, script *models.Script, mu *sync.Mutex) {
	// Get host
	host, err := w.hostSvc.GetHost(hostID)
	if err != nil {
		w.execSvc.UpdateHostExecutionStatus(executionID, hostID, models.ExecutionStatusFailed, "", fmt.Sprintf("Host not found: %v", err), -1)
		return
	}

	// Create context with cancel for this host execution
	hostCtx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()

	// Register cancel function (mutex protected since multiple goroutines may call)
	mu.Lock()
	w.execSvc.RegisterCancelFunc(executionID, cancel)
	mu.Unlock()

	// Update host execution to running
	w.execSvc.UpdateHostExecutionStatus(executionID, hostID, models.ExecutionStatusRunning, "", "", 0)

	// Publish status to WebSocket
	w.publishStatus(ctx, executionID, "running")

	// Execute script
	output, exitCode, err := w.sshExecutor.ExecuteScriptOnHost(hostCtx, host, script)

	// Publish output to WebSocket
	w.publishOutput(ctx, executionID, hostID, host.Hostname, output, "output")

	// Process result
	if err != nil {
		if hostCtx.Err() == context.Canceled {
			w.execSvc.UpdateHostExecutionStatus(executionID, hostID, models.ExecutionStatusCancelled, output, "Cancelled by user", exitCode)
		} else {
			w.execSvc.UpdateHostExecutionStatus(executionID, hostID, models.ExecutionStatusFailed, output, err.Error(), exitCode)
		}
	} else {
		status := models.ExecutionStatusSuccess
		if exitCode != 0 {
			status = models.ExecutionStatusFailed
		}
		w.execSvc.UpdateHostExecutionStatus(executionID, hostID, status, output, "", exitCode)
	}
}

// buildParallelOutputSummary builds a summary from all host executions
func (w *ExecutionWorker) buildParallelOutputSummary(hostExecutions []models.HostExecution) string {
	var sb strings.Builder
	for _, he := range hostExecutions {
		hostName := ""
		if host, err := w.hostSvc.GetHost(he.HostID); err == nil {
			hostName = host.Hostname
		}
		sb.WriteString(fmt.Sprintf("\n=== Host: %s (exit %d) ===\n%s\n", hostName, he.ExitCode, truncateOutput(he.Output, 500)))
	}
	return truncateOutput(sb.String(), maxOutputSummaryLen)
}

// determineFinalStatus calculates the final status based on results
func (w *ExecutionWorker) determineFinalStatus(success, failed, total int) models.ExecutionStatus {
	if failed == 0 && success == total {
		return models.ExecutionStatusSuccess
	}
	if failed == total {
		return models.ExecutionStatusFailed
	}
	if success > 0 && failed > 0 {
		return models.ExecutionStatusPartial
	}
	return models.ExecutionStatusFailed
}

// failExecution marks an execution as failed
func (w *ExecutionWorker) failExecution(executionID string, reason string) {
	if err := w.execSvc.UpdateExecutionStatus(executionID, models.ExecutionStatusFailed, reason); err != nil {
		log.Printf("Failed to update execution status: %v", err)
	}
}

// cancelExecution marks an execution as cancelled
func (w *ExecutionWorker) cancelExecution(executionID string) {
	if err := w.execSvc.UpdateExecutionStatus(executionID, models.ExecutionStatusCancelled, "Cancelled by user"); err != nil {
		log.Printf("Failed to update execution status: %v", err)
	}
}

// publishOutput publishes execution output to Redis pub/sub for WebSocket streaming
func (w *ExecutionWorker) publishOutput(ctx context.Context, executionID string, hostID uint, hostName string, output string, status string) {
	if w.pubsubSvc == nil {
		return // Pub/sub not configured, skip
	}

	msg := &OutputMessage{
		Type:    "output",
		HostID:  hostID,
		HostName: hostName,
		Data:    output,
	}

	if err := w.pubsubSvc.PublishOutput(ctx, executionID, msg); err != nil {
		log.Printf("Failed to publish output: %v", err)
	}
}

// publishStatus publishes execution status change to Redis pub/sub
func (w *ExecutionWorker) publishStatus(ctx context.Context, executionID string, status string) {
	if w.pubsubSvc == nil {
		return
	}

	msg := &OutputMessage{
		Type: status,
		Data: status,
	}

	if err := w.pubsubSvc.PublishOutput(ctx, executionID, msg); err != nil {
		log.Printf("Failed to publish status: %v", err)
	}
}

// publishComplete publishes completion message to Redis pub/sub
func (w *ExecutionWorker) publishComplete(ctx context.Context, executionID string, finalStatus string) {
	if w.pubsubSvc == nil {
		return
	}

	msg := &OutputMessage{
		Type: "complete",
		Data: finalStatus,
	}

	if err := w.pubsubSvc.PublishOutput(ctx, executionID, msg); err != nil {
		log.Printf("Failed to publish complete: %v", err)
	}
}
