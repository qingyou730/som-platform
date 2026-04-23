package services

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"strings"
	"time"

	"som-platform/models"

	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

const (
	maxOutputSummaryLen = 2000
)

type ExecutionWorker struct {
	db           *gorm.DB
	redis        *redis.Client
	execSvc      *ExecutionService
	hostSvc      *HostService
	scriptSvc    *ScriptService
	sshExecutor  *SSHExecutor
	stopCh       chan struct{}
	running      bool
}

// NewExecutionWorker creates a new execution worker
func NewExecutionWorker(
	db *gorm.DB,
	redisClient *redis.Client,
	execSvc *ExecutionService,
	hostSvc *HostService,
	scriptSvc *ScriptService,
	sshExecutor *SSHExecutor,
) *ExecutionWorker {
	return &ExecutionWorker{
		db:          db,
		redis:       redisClient,
		execSvc:     execSvc,
		hostSvc:     hostSvc,
		scriptSvc:   scriptSvc,
		sshExecutor: sshExecutor,
		stopCh:      make(chan struct{}),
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

	// Execute based on mode (serial for now)
	switch task.Mode {
	case "serial":
		w.executeSerial(ctx, task, script)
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

		// Execute script
		output, exitCode, err := w.sshExecutor.ExecuteScriptOnHost(hostCtx, host, script)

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

	log.Printf("Execution %s completed with status: %s (success: %d, failed: %d)", task.ExecutionID, finalStatus, successCount, failedCount)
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
