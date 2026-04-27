# Phase 4: Service Layer & SSH Client - Research

**Researched:** 2026-04-23
**Domain:** SSH Execution Service Layer with Async Task Queue
**Confidence:** HIGH (existing codebase patterns + established library APIs)

## Summary

Phase 4 delivers the SSH execution service layer with async task submission via Redis queue, serial execution mode, execution state tracking, and task cancellation. This phase builds on Phase 3's Credential/Host/Script models and AES-256-GCM encryption, integrating them into a complete execution pipeline. The execution engine uses a parent-child table design (Execution/HostExecution) for tracking per-host results, with Redis as the async job queue backend.

**Primary recommendation:** Use go-redis/v9 for Redis queue (BRPOPLPUSH pattern for reliability), sonyflake for Snowflake ID generation, and extend the existing golang.org/x/crypto/ssh patterns from Phase 3 for SSH session execution.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Execution request body contains `script_id` + `host_ids` (array)
- **D-02:** execution_id uses Snowflake algorithm
- **D-03:** API immediately returns 202 + execution_id, execution is async
- **D-04:** Redis message queue as async execution backend
- **D-05:** Go Context cancel + SSH disconnect for cancellation
- **D-06:** Execution state persisted in MySQL
- **D-07/D-08:** Parent-child table design: Execution (overview) + HostExecution (per-host results)
- **D-09:** Only admin can submit execution requests (PERM-01)
- **D-10:** Normal users can view execution records (PERM-02)

### Claude's Discretion
- Redis connection configuration details
- Snowflake worker ID allocation strategy
- WebSocket progress push mechanism (Phase 5)
- Output log storage strategy (Phase 5)

### Deferred Ideas (OUT OF SCOPE)
- Script parameterization (SCRIPT-04) -> Phase 6 or v2
- Parallel execution mode (EXEC-06) -> Phase 5
- WebSocket real-time logs (EXEC-05) -> Phase 5
- Execution approval workflow -> v2

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXEC-01 | User selects script + host list, submits execution, gets 202 + execution_id | Redis queue enqueue pattern, async return pattern |
| EXEC-02 | Serial execution mode (sequential host execution) | Sequential iteration with state updates |
| EXEC-03 | Execution state tracking: pending -> running -> success/failed/partial | State machine design with MySQL persistence |
| EXEC-07 | User can cancel running task (cancel signal to SSH session) | Context cancellation + session close |
| PERM-01 | Only admin can execute scripts | Casbin policy extension for execution endpoints |
| PERM-02 | Normal users can view execution records (read-only) | Casbin policy for GET on execution endpoints |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| golang.org/x/crypto/ssh | v0.50.0 (existing) | SSH client | Phase 3 established, standard Go SSH library |
| github.com/redis/go-redis/v9 | latest | Redis client | Official Redis Go client, v9 is current stable |
| github.com/sony/sonyflake | latest | Snowflake ID generation | Lightweight, Twitter Snowflake implementation |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| github.com/google/uuid | v1.6.0 (existing) | UUID utilities | Fallback if snowflake unavailable |
| gorm.io/gorm | v1.31.1 (existing) | ORM | Execution model persistence |

### Dependencies to Add
```bash
go get github.com/redis/go-redis/v9@latest
go get github.com/sony/sonyflake@latest
```

## Architecture Patterns

### Recommended Project Structure
```
services/
├── execution_svc.go        # Execution CRUD + state management
├── execution_worker.go     # Redis queue consumer + SSH execution
├── credential_svc.go       # (existing)
├── host_svc.go             # (existing)
└── script_svc.go           # (existing)

models/
├── execution.go            # Execution parent record
├── host_execution.go       # HostExecution child record
├── credential.go           # (existing)
├── host.go                 # (existing)
└── script.go              # (existing)

pkg/
├── queue/
│   ├── redis.go            # Redis client + queue operations
│   └── job.go              # Job definition + serialization
├── idgen/
│   └── snowflake.go        # Snowflake ID generation
└── crypto/                 # (existing)
```

### Pattern 1: Redis Work Queue with BRPOPLPUSH

**What:** Reliable work queue pattern using BRPOPLPUSH to move jobs from main queue to processing queue.

**When to use:** Async task execution where jobs must not be lost on worker crash.

**Example:**
```go
// Enqueue job (from API handler)
func (q *RedisQueue) Enqueue(ctx context.Context, job *Job) error {
    data, _ := json.Marshal(job)
    return q.client.RPush(ctx, "execution:queue", data).Err()
}

// Worker consumes jobs (from execution_worker.go)
func (w *ExecutionWorker) Run(ctx context.Context) {
    for {
        select {
        case <-ctx.Done():
            return
        default:
            // BRPOPLPUSH: pop from queue and push to processing list
            // If worker crashes, job remains in processing list for recovery
            result, err := w.queue.BRPopLPush(ctx, "execution:queue", "execution:processing", 5*time.Second)
            if err != nil {
                continue
            }
            w.processJob(ctx, result)
        }
    }
}
```

**Source:** Go-Redis documentation, standard work queue pattern

### Pattern 2: Execution State Machine

**What:** State transitions tracked in MySQL with timestamps for each state.

**When to use:** Long-running async operations needing status tracking.

**Example:**
```go
type ExecutionStatus string

const (
    StatusPending    ExecutionStatus = "pending"
    StatusRunning    ExecutionStatus = "running"
    StatusSuccess    ExecutionStatus = "success"
    StatusFailed     ExecutionStatus = "failed"
    StatusPartial    ExecutionStatus = "partial"   // Some hosts succeeded
    StatusCancelled  ExecutionStatus = "cancelled"
)

// State transitions:
// pending -> running (worker picks up job)
// running -> success (all hosts completed successfully)
// running -> failed (all hosts failed)
// running -> partial (some hosts succeeded)
// running -> cancelled (user requested cancellation)
```

### Pattern 3: SSH Session Execution with Context Cancellation

**What:** SSH session wrapped with Go context for timeout and cancellation.

**When to use:** Remote command execution with deadline/cancellation support.

**Example:**
```go
func executeWithContext(ctx context.Context, client *ssh.Client, cmd string) (string, error) {
    session, err := client.NewSession()
    if err != nil {
        return "", err
    }
    defer session.Close()

    // Run command in goroutine
    var stdout, stderr bytes.Buffer
    session.Stdout = &stdout
    session.Stderr = &stderr

    errCh := make(chan error, 1)
    go func() {
        errCh <- session.Run(cmd)
    }()

    select {
    case <-ctx.Done():
        session.Signal(ssh.SIGKILL)
        return "", ctx.Err()
    case err := <-errCh:
        if err != nil {
            return "", fmt.Errorf("ssh error: %v, stderr: %s", err, stderr.String())
        }
        return stdout.String(), nil
    }
}
```

**Source:** golang.org/x/crypto/ssh documentation, Phase 3 established patterns

### Pattern 4: Parent-Child Execution Records

**What:** Execution table stores overview, HostExecution table stores per-host results.

**When to use:** Batch operations on multiple targets with individual tracking.

**Example:**
```go
// Parent: overall execution record
type Execution struct {
    ID            uint64          `gorm:"primaryKey"`
    ScriptID     uint            `gorm:"not null"`
    ScriptName   string          `gorm:"type:varchar(100)"`
    Hosts        string          `gorm:"type:json"`   // [1,2,3]
    Status       ExecutionStatus `gorm:"type:enum('pending','running','success','failed','partial','cancelled')"`
    CreatedBy    uint            `gorm:"not null"`
    CreatedAt    time.Time
    StartedAt    *time.Time
    FinishedAt   *time.Time
    OutputSummary string          `gorm:"type:text"`   // Truncated combined output
}

// Child: per-host execution result
type HostExecution struct {
    ID          uint64          `gorm:"primaryKey"`
    ExecutionID uint64         `gorm:"not null;index"`
    HostID      uint           `gorm:"not null"`
    HostName    string         `gorm:"type:varchar(100)"`
    Status      ExecutionStatus `gorm:"type:enum('pending','running','success','failed','cancelled')"`
    StartedAt   *time.Time
    FinishedAt  *time.Time
    Output      string         `gorm:"type:text"`   // Full output
    Error       string         `gorm:"type:text"`   // Error message if failed
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| ID Generation | Custom Snowflake | github.com/sony/sonyflake | Snowflake has proven time-ordering and collision prevention; custom implementations often have bugs |
| Redis Queue | Raw Redis commands | go-redis/v9 client | Connection pooling, retry logic, error handling built-in |
| SSH Session Management | Raw ssh.Client | Wrap with context + defer Close | Ensures cleanup on timeout/cancellation |

**Key insight:** SSH session leaks are catastrophic (orphaned connections). Always defer session.Close() immediately after session creation.

## Runtime State Inventory

> This section is not applicable - Phase 4 is a greenfield implementation for new models/services, not a rename/refactor/migration phase.

**Verified:** No runtime state exists for Phase 4 components (models, services, controllers do not exist yet).

## Common Pitfalls

### Pitfall 1: SSH Session Leak on Timeout/Cancellation
**What goes wrong:** SSH sessions remain open after context cancellation, accumulating orphaned connections.
**Why it happens:** Not deferring session.Close() immediately after session creation.
**How to avoid:**
```go
session, err := client.NewSession()
if err != nil {
    return err
}
defer session.Close()  // ALWAYS defer immediately
```
**Warning signs:** SSH connection count grows, `show processlist` shows many sleep states.

### Pitfall 2: Redis Connection Pool Exhaustion
**What goes wrong:** Redis client runs out of connections under load.
**Why it happens:** Default pool size too small for concurrent workers; connections not returned properly.
**How to avoid:**
```go
// Configure adequate pool size
redis.NewClient(&redis.Options{
    PoolSize: 100,  // Match expected concurrency
    MinIdleConns: 10,
})
```
**Warning signs:** "connection pool exhausted" errors, Redis timeout errors.

### Pitfall 3: Race Condition in State Machine
**What goes wrong:** Execution marked as success before all HostExecutions complete.
**Why it happens:** Checking completion status without proper locking or atomic operations.
**How to avoid:** Use database transactions with row locking; update HostExecution status first, then recalculate Execution status atomically.

### Pitfall 4: Job Lost on Worker Crash
**What goes wrong:** Job removed from queue before processing completes; worker crashes mid-execution.
**Why it happens:** Using RPop/LPop instead of BRPOPLPUSH.
**How to avoid:** Use BRPOPLPUSH to move job to processing list; process completes -> LREM from processing list.

### Pitfall 5: Context Propagation Failure
**What goes wrong:** SSH session continues after user cancels because context wasn't properly checked.
**Why it happens:** Starting goroutine without passing context or not checking context in select.
**How to avoid:**
```go
go func() {
    err := session.Run(cmd)
    // MUST check context or signal channel
}()
// Must use select with ctx.Done() or ctx.Wait()
```

## Code Examples

### Enqueue Execution Job (API Handler)
```go
// POST /api/v1/executions
func SubmitExecution(c *gin.Context) {
    var req struct {
        ScriptID uint   `json:"scriptId" binding:"required"`
        HostIDs  []uint `json:"hostIds" binding:"required,min=1"`
    }
    if err := c.ShouldBindJSON(&req); err != nil {
        response.Error(c, 400, "invalid request")
        return
    }

    // Generate Snowflake ID
    executionID := idgen.NextID()

    // Create Execution record (pending)
    exec := &models.Execution{
        ID:       executionID,
        ScriptID: req.ScriptID,
        Hosts:    hostIDsToJSON(req.HostIDs),
        Status:   models.StatusPending,
        CreatedBy: getUserID(c),
    }
    if err := db.Create(exec).Error; err != nil {
        response.Error(c, 500, "failed to create execution")
        return
    }

    // Enqueue job to Redis
    job := &queue.Job{
        ExecutionID: executionID,
        ScriptID:    req.ScriptID,
        HostIDs:     req.HostIDs,
    }
    if err := q.Enqueue(c.Request.Context(), job); err != nil {
        response.Error(c, 500, "failed to enqueue job")
        return
    }

    response.Success(c, 202, gin.H{"executionId": executionID})
}
```

### Execution Worker Main Loop
```go
func (w *ExecutionWorker) Run(ctx context.Context) {
    for {
        select {
        case <-ctx.Done():
            return
        default:
            result, err := w.queue.BRPopLPush(ctx, "execution:queue", "execution:processing", 5*time.Second)
            if err != nil {
                if ctx.Err() != nil {
                    return
                }
                continue
            }

            var job queue.Job
            if err := json.Unmarshal([]byte(result), &job); err != nil {
                w.queue.LREM(ctx, "execution:processing", result)
                continue
            }

            w.processJob(ctx, &job)
            w.queue.LREM(ctx, "execution:processing", result)
        }
    }
}
```

### Serial Execution Loop
```go
func (w *ExecutionWorker) processJob(ctx context.Context, job *queue.Job) {
    // Update Execution to running
    w.updateExecutionStatus(job.ExecutionID, models.StatusRunning)

    script, _ := w.scriptSvc.GetScript(job.ScriptID)
    hosts, _ := w.hostSvc.GetHosts(job.HostIDs)

    var successCount, failCount int
    for i, host := range hosts {
        // Check cancellation
        if w.isCancelled(job.ExecutionID) {
            w.updateHostExecutionStatus(job.ExecutionID, host.ID, models.StatusCancelled)
            w.updateExecutionStatus(job.ExecutionID, models.StatusCancelled)
            return
        }

        w.updateHostExecutionStatus(job.ExecutionID, host.ID, models.StatusRunning)

        output, err := w.executeOnHost(ctx, host, script)

        if err != nil {
            w.saveHostExecutionOutput(job.ExecutionID, host.ID, output, err.Error(), models.StatusFailed)
            failCount++
        } else {
            w.saveHostExecutionOutput(job.ExecutionID, host.ID, output, "", models.StatusSuccess)
            successCount++
        }

        // Update progress (for WebSocket in Phase 5)
        w.updateProgress(job.ExecutionID, i+1, len(hosts))
    }

    // Determine final status
    if failCount == 0 {
        w.updateExecutionStatus(job.ExecutionID, models.StatusSuccess)
    } else if successCount == 0 {
        w.updateExecutionStatus(job.ExecutionID, models.StatusFailed)
    } else {
        w.updateExecutionStatus(job.ExecutionID, models.StatusPartial)
    }
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Synchronous SSH execution | Async with Redis queue | Phase 4 | API returns immediately, execution in background |
| No execution tracking | State machine in MySQL | Phase 4 | Full audit trail of execution history |

**Deprecated/outdated:**
- None relevant to Phase 4

## Open Questions

1. **Snowflake Worker ID Allocation**
   - What we know: Need unique worker IDs for Snowflake
   - What's unclear: How to assign worker IDs in containerized environment (K8s Pod name as ID?)
   - Recommendation: Use Pod hostname as worker ID source, with config fallback

2. **Redis Connection Details**
   - What we know: User wants Redis for async queue
   - What's unclear: host/port/password from config
   - Recommendation: Add Redis config to config.yaml, support AUTH

3. **Execution Cancellation Persistence**
   - What we know: Context cancellation triggers SSH session close
   - What's unclear: Should cancelled status persist if worker crashes?
   - Recommendation: Store cancellation flag in DB, check on worker restart

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Redis | Job queue | No | - | Docker compose provided in Phase 4 |
| MySQL | Execution state | Yes | 8.0 | - |

**Missing dependencies with no fallback:**
- None identified

**Missing dependencies with fallback:**
- Redis: Will be provided via docker-compose.yml in Phase 4 deliverables

## Sources

### Primary (HIGH confidence)
- golang.org/x/crypto/ssh - SSH client API (Phase 3 established usage)
- github.com/redis/go-redis/v9 - Redis client documentation
- github.com/sony/sonyflake - Snowflake ID generation
- Phase 3 codebase - CredentialService, HostService, crypto.AES patterns

### Secondary (MEDIUM confidence)
- Go Redis work queue patterns - Community best practices

### Tertiary (LOW confidence)
- None requiring validation

## Validation Architecture

### Test Strategy

Phase 4 implements SSH execution service layer with async task queue. Validation focuses on:

1. **Model correctness**: Execution and HostExecution models have correct fields and relationships
2. **Queue integration**: Redis queue enqueue/dequeue works correctly
3. **State machine**: Status transitions (pending→running→success/failed/partial/cancelled) are correct
4. **SSH execution**: Commands execute correctly on remote hosts
5. **Cancellation**: Context cancellation properly terminates running SSH sessions
6. **Permission enforcement**: Admin-only execution, user read access

### Test Approach

**Framework:** Go standard library `testing` package (per CLAUDE.md conventions)
**Test location:** `services/execution_svc_test.go`, `services/execution_worker_test.go`

### Key Test Scenarios

| Scenario | Requirement | Test Type |
|----------|-------------|-----------|
| Submit execution returns 202 + execution_id | EXEC-01 | Unit |
| Execution record created in DB with pending status | EXEC-01 | Unit |
| Worker picks up job from Redis queue | EXEC-01 | Integration |
| Serial execution processes hosts sequentially | EXEC-02 | Unit |
| Status transitions: pending→running→success | EXEC-03 | Unit |
| Status transitions: pending→running→partial | EXEC-03 | Unit |
| Status transitions: pending→running→cancelled | EXEC-07 | Unit |
| Context cancellation closes SSH session | EXEC-07 | Unit |
| Admin can submit execution | PERM-01 | Unit |
| Non-admin cannot submit execution | PERM-01 | Unit |
| All users can view executions | PERM-02 | Unit |

### Manual Verification Required

| Behavior | Why Manual | Verification |
|----------|-----------|--------------|
| Actual SSH execution on remote host | Requires live SSH server | Run integration test against test server |
| Redis queue durability | Requires Redis instance | Manual docker-compose up + test |

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Libraries verified in go.mod/Context7
- Architecture: HIGH - Follows existing codebase patterns (controller/service/model)
- Pitfalls: MEDIUM - Based on general Go SSH knowledge, not Phase 4 specific testing

**Research date:** 2026-04-23
**Valid until:** 2026-05-23 (30 days - stable domain)
