# Phase 4: Service Layer & SSH Client - Research

**Researched:** 2026-04-23
**Domain:** Go SSH execution, Redis queue, async task processing
**Confidence:** HIGH

## Summary

Phase 4 implements the SSH execution service layer with async task submission via Redis queue, serial execution mode, state tracking, and task cancellation. The phase builds upon Phase 3's credential/host/script models and encryption foundation.

**Primary recommendation:** Use `github.com/redis/go-redis/v9` (v9.18.0) for Redis queue operations with LPUSH/BRPOP pattern, `github.com/bwmarrin/snowflake` for execution ID generation, and extend the existing `SSHAuthMethod` interface from `host_svc.go` for script execution.

## User Constraints (from CONTEXT.md)

### Locked Decisions

| Decision | Description |
|----------|-------------|
| D-01 | Execution request contains `script_id` + `host_ids` (array) |
| D-02 | `execution_id` uses Snowflake algorithm |
| D-03 | API returns 202 + `execution_id` immediately, execution is async |
| D-04 | Redis message queue as async execution backend |
| D-05 | Go Context cancel + SSH session close for cancellation |
| D-06 | Execution state persisted in MySQL |
| D-07 | Execution Record fields: `execution_id`, `script_id`, `hosts` (JSON array), `status`, `created_by`, `created_at`, `started_at`, `finished_at`, `output_summary` |
| D-08 | Parent-child table design: `Execution` (main) + `HostExecution` (per-host detail) |
| D-09 | Only admin role can submit execution requests (PERM-01) |
| D-10 | Normal users can view execution records (PERM-02) |

### Claude's Discretion

- Redis connection configuration (host/port/password)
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
| EXEC-01 | Submit execution request (script + host list), return 202 + execution_id immediately | Redis queue LPUSH pattern, Snowflake ID generation |
| EXEC-02 | Serial execution mode (sequential host execution) | Channel-based work distribution, sequential iteration |
| EXEC-03 | Execution state tracking: pending -> running -> success/failed/partial/cancelled | State machine in MySQL, HostExecution per-host status |
| EXEC-07 | User can cancel running task (cancel signal to SSH session) | Context.WithCancel, SSH session Close |
| PERM-01 | Only admin can execute scripts | Casbin policy extension for execution endpoints |
| PERM-02 | Normal users can view execution records (read-only) | Casbin policy for GET endpoints |

## Standard Stack

### Core Dependencies

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| github.com/redis/go-redis/v9 | v9.18.0 | Redis client | Official Go Redis client, v9 is current stable |
| github.com/bwmarrin/snowflake | latest | Snowflake ID generation | De facto standard for distributed ID generation in Go |
| golang.org/x/crypto/ssh | v0.50.0 | SSH client | Already in project, used for connection testing |

### Supporting Libraries

| Library | Purpose | When to Use |
|---------|---------|-------------|
| encoding/json | JSON serialization | Task payloads, output storage |
| context | Cancellation | Task cancellation propagation |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| go-redis | github.com/go-redis/redis/v8 | v8 is older, v9 is current stable |
| bwmarrin/snowflake | toyflake | bwmarrin is more widely used and maintained |
| Redis queue | In-memory channel queue | Redis needed for multi-worker deployments; in-memory OK for single instance but not scaled |

**Installation:**
```bash
go get github.com/redis/go-redis/v9@latest
go get github.com/bwmarrin/snowflake@latest
```

## Architecture Patterns

### Recommended Project Structure

```
services/
├── execution_svc.go        # Execution service: submit, cancel, query
├── execution_worker.go     # Worker: consume Redis queue, execute SSH
└── ssh_executor.go        # SSH execution logic (reuses auth patterns)

models/
├── execution.go           # Execution + HostExecution models
└── execution.go           # (or execution_record.go if naming conflict)

controllers/
└── execution_controller.go # HTTP handlers, returns 202 + execution_id

routes/
└── execution_routes.go     # Route registration
```

### Pattern 1: Redis Queue Producer-Consumer

**What:** Async task processing using Redis as a message queue
**When to use:** When API returns immediately but work happens in background
**Example:**
```go
// Producer - submit task to queue
func (s *ExecutionService) SubmitExecution(scriptID uint, hostIDs []uint, userID uint) (string, error) {
    executionID := snowflake.NewNode(1).Generate().String()
    task := ExecutionTask{
        ExecutionID: executionID,
        ScriptID:    scriptID,
        HostIDs:     hostIDs,
        UserID:      userID,
        Mode:        "serial",
    }
    payload, _ := json.Marshal(task)
    s.redis.LPush(ctx, "execution:queue", payload)
    return executionID, nil
}

// Consumer - worker process
func (w *ExecutionWorker) Start() {
    for {
        result, err := w.redis.BRPop(ctx, 5*time.Second, "execution:queue")
        if err != nil {
            continue
        }
        var task ExecutionTask
        json.Unmarshal(result, &task)
        w.executeSerial(task)
    }
}
```

### Pattern 2: Serial Execution with State Machine

**What:** Sequential host execution with persistent state tracking
**When to use:** EXEC-02 requirement for serial execution mode
**Example:**
```go
func (w *ExecutionWorker) executeSerial(task ExecutionTask) {
    // Update main execution to running
    w.updateExecutionStatus(task.ExecutionID, "running")

    hosts, _ := w.hostSvc.ListHostsByIDs(task.HostIDs)
    successCount := 0
    for _, host := range hosts {
        // Create HostExecution record
        w.createHostExecution(task.ExecutionID, host.ID, "pending")

        // Execute on host
        status := w.executeOnHost(host, task.ScriptID)
        w.updateHostExecutionStatus(task.ExecutionID, host.ID, status)

        if status == "success" {
            successCount++
        }

        // Check for cancellation
        if w.isCancelled(task.ExecutionID) {
            w.updateExecutionStatus(task.ExecutionID, "cancelled")
            return
        }
    }

    // Finalize
    finalStatus := w.determineFinalStatus(successCount, len(hosts))
    w.updateExecutionStatus(task.ExecutionID, finalStatus)
}
```

### Pattern 3: Task Cancellation via Context

**What:** Use Go context for graceful task cancellation
**When to use:** When user requests cancellation of long-running task
**Example:**
```go
type ExecutionWorker struct {
    redis        *redis.Client
    cancelFuncs  map[string]context.CancelFunc // executionID -> cancel
    mu           sync.RWMutex
}

func (w *ExecutionWorker) CancelExecution(executionID string) error {
    w.mu.Lock()
    defer s.mu.Unlock()
    if cancel, ok := w.cancelFuncs[executionID]; ok {
        cancel()  // Signal cancellation
        delete(w.cancelFuncs, executionID)
    }
    return nil
}

func (w *ExecutionWorker) executeOnHost(ctx context.Context, host models.Host, scriptID uint) string {
    ctx, cancel := context.WithCancel(ctx)
    w.mu.Lock()
    w.cancelFuncs[executionID] = cancel
    w.mu.Unlock()
    defer cancel()

    // SSH execution with context timeout
    done := make(chan error, 1)
    go func() {
        done <- w.runSSHSession(ctx, host, script)
    }()

    select {
    case <-ctx.Done():
        return "cancelled"
    case err := <-done:
        if err != nil {
            return "failed"
        }
        return "success"
    }
}
```

### Pattern 4: SSH Execution (extends Phase 3 patterns)

**What:** Reuse existing SSHAuthMethod interface from host_svc.go for script execution
**When to use:** When executing scripts on remote hosts
**Example:**
```go
func (e *SSHExecutor) ExecuteScript(host *models.Host, cred *models.Credential, script *models.Script) (string, error) {
    password, _ := e.credService.DecryptSecret(cred)

    var auth SSHAuthMethod
    switch cred.Type {
    case models.CredentialTypePassword:
        auth = PasswordAuth{Password: password}
    case models.CredentialTypePrivateKey:
        auth = PrivateKeyAuth{PrivateKey: password}
    }

    config := &ssh.ClientConfig{
        User:            cred.Username,
        Auth:            auth.Auth(),
        HostKeyCallback: ssh.InsecureIgnoreHostKey(),
        Timeout:         30 * time.Second,
    }

    client, err := ssh.Dial("tcp", fmt.Sprintf("%s:%d", host.Hostname, host.Port), config)
    if err != nil {
        return "", err
    }
    defer client.Close()

    session, err := client.NewSession()
    if err != nil {
        return "", err
    }
    defer session.Close()

    // Use interpreter to run script
    cmd := fmt.Sprintf("%s << 'EOF'\n%s\nEOF", script.Interpreter, script.Content)
    output, err := session.CombinedOutput(cmd)
    return string(output), err
}
```

### Anti-Patterns to Avoid

- **Don't use `bash -c` to execute user scripts:** Security risk - shell injection. Use interpreter directly with heredoc as shown above.
- **Don't block the HTTP request for SSH execution:** Must return 202 immediately; execute in background worker.
- **Don't store execution logs in memory:** Persist to MySQL or Redis immediately; memory is lost on crash.
- **Don't use SSH session after context cancellation:** Always check context before/during SSH operations.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Distributed ID generation | Custom ID service with locks | bwmarrin/snowflake | Handles clock sync, node coordination |
| Redis queue operations | Raw TCP sockets | go-redis/v9 | Connection pooling, retry, error handling |
| SSH connection pooling | Manual connection management | ssh.Client pooling | Resource management, connection reuse |
| Cancellation signaling | Global variables | Go context | Standard Go pattern, composable |

**Key insight:** Redis queue pattern (LPUSH + BRPOP) is the standard approach for task queues in Go. Don't implement custom queue logic when go-redis provides battle-tested primitives.

## Runtime State Inventory

> This section is not applicable to Phase 4 as it is a greenfield service layer implementation, not a rename/refactor/migration phase. No runtime state exists for the new execution service until the phase is implemented.

## Common Pitfalls

### Pitfall 1: Redis Connection Not Initialized at Startup
**What goes wrong:** Worker panics on startup if Redis is unavailable
**Why it happens:** No graceful handling of Redis connection failures
**How to avoid:** Use `redis.Connect()` with timeout, implement retry with backoff, fail gracefully if Redis unavailable
**Warning signs:** `redis: connection refused` in logs, worker exits immediately

### Pitfall 2: Snowflake Node ID Collision
**What goes wrong:** Duplicate execution IDs if multiple workers have same node ID
**Why it happens:** Not configuring unique node ID per worker
**How to avoid:** Pass worker ID via config/env (`SNOWFLAKE_WORKER_ID`), use Pod name hash in K8s
**Warning signs:** "duplicate key" errors in database

### Pitfall 3: SSH Session Not Closed on Cancellation
**What goes wrong:** Zombie SSH sessions consuming server resources
**Why it happens:** Not deferring session.Close() after session creation
**How to avoid:** Always use `defer session.Close()` immediately after `client.NewSession()`
**Warning signs:** SSH connections accumulating, `Too many open files` errors

### Pitfall 4: Race Condition in Cancel Map
**What goes wrong:** Concurrent map access panic when multiple goroutines access cancelFuncs map
**Why it happens:** `map` is not thread-safe in Go
**How to avoid:** Use `sync.RWMutex` as shown in Pattern 3, or use `sync.Map`
**Warning signs:** `fatal error: concurrent map read and map write`

### Pitfall 5: Execution State Inconsistent on Crash
**What goes wrong:** Execution stuck in "running" state if worker crashes mid-execution
**Why it happens:** No heartbeat mechanism or timeout-based recovery
**How to avoid:** Implement periodic heartbeat update, use execution timeout, implement stale execution cleanup
**Warning signs:** "running" executions that never complete

## Code Examples

### Redis Queue Operations (go-redis/v9)

```go
import "github.com/redis/go-redis/v9"

// LPUSH - enqueue task
err := rdb.LPush(ctx, "execution:queue", payload).Err()

// BRPOP - dequeue task with blocking (5 second timeout)
result, err := rdb.BRPop(ctx, 5*time.Second, "execution:queue").Result()
if err == redis.Nil {
    continue // timeout, no item
}

// JSON payload
type ExecutionTask struct {
    ExecutionID string `json:"execution_id"`
    ScriptID    uint   `json:"script_id"`
    HostIDs     []uint `json:"host_ids"`
    UserID      uint   `json:"user_id"`
    Mode        string `json:"mode"`
}
```

### Snowflake ID Generation

```go
import "github.com/bwmarrin/snowflake"

func init() {
    // Configure worker ID from environment or config
    n, err := snowflake.NewNode(1) // 1 = worker ID (configurable)
    if err != nil {
        log.Fatal(err)
    }
    globalNode = n
}

func GenerateExecutionID() string {
    return globalNode.Generate().String() // Returns base36 string like "18234695271186944"
}
```

### SSH Execution with Context (extends existing patterns)

```go
import "golang.org/x/crypto/ssh"

func (e *SSHExecutor) ExecuteWithContext(ctx context.Context, host *models.Host, cred *models.Credential, script *models.Script) (string, error) {
    // Create context with timeout
    ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
    defer cancel()

    // Build SSH config (reuse existing auth patterns)
    config := &ssh.ClientConfig{
        User:            cred.Username,
        Auth:            e.buildAuthMethods(cred),
        HostKeyCallback: ssh.InsecureIgnoreHostKey(),
        Timeout:         30 * time.Second,
    }

    // Connect
    addr := fmt.Sprintf("%s:%d", host.Hostname, host.Port)
    client, err := ssh.Dial("tcp", addr, config)
    if err != nil {
        return "", err
    }
    defer client.Close()

    // Create session
    session, err := client.NewSession()
    if err != nil {
        return "", err
    }
    defer session.Close()

    // Execute with context-aware I/O
    done := make(chan error, 1)
    var output bytes.Buffer
    session.Stdout = &output
    session.Stderr = &output

    go func() {
        // Build command based on interpreter
        cmd := fmt.Sprintf("%s << 'SCRIPT_EOF'\n%s\nSCRIPT_EOF", script.Interpreter, script.Content)
        done <- session.Run(cmd)
    }()

    select {
    case <-ctx.Done():
        session.Close()
        return output.String(), ctx.Err()
    case err := <-done:
        return output.String(), err
    }
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| SSH test only (Phase 3) | Full script execution with output capture | Phase 4 | Enables automation workflows |
| Sync execution | Async via Redis queue | Phase 4 | Non-blocking API, better UX |
| No cancellation | Context-based cancellation | Phase 4 | User control over long-running tasks |
| No execution tracking | State machine persisted in MySQL | Phase 4 | Full audit trail |

**Deprecated/outdated:**
- ssh.DialTimeout: Use context-based dial with timeout instead
- session.Run: Consider session.Start for interactive output streaming (Phase 5)

## Open Questions

1. **Redis configuration management**
   - What we know: Need Redis for async queue, go-redis/v9 is standard client
   - What's unclear: Redis connection details (host/port/password) - not in current config.go
   - Recommendation: Add RedisConfig to config.go, support docker-compose for local dev

2. **Snowflake worker ID allocation**
   - What we know: Need unique node ID per worker instance
   - What's unclear: How many workers will run, static vs dynamic allocation
   - Recommendation: Use config-based static allocation (1-1023), document for K8s deployment

3. **Execution timeout strategy**
   - What we know: Context-based timeout is standard Go pattern
   - What's unclear: Default timeout value, per-script vs global timeout
   - Recommendation: Default 5 minutes, make configurable via config.yaml

4. **Worker deployment model**
   - What we know: Redis queue enables horizontal scaling
   - What's unclear: Embedded worker (same process) vs standalone worker deployment
   - Recommendation: Start with embedded worker in main.go for simplicity, can extract later

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| MySQL 8.0 | Execution state persistence | Yes | 8.0 | None (required) |
| Redis | Async task queue | No | - | Skip async, use goroutine channel (not for production) |
| Go 1.24+ | Runtime | Yes | 1.25.0 | None |

**Missing dependencies with no fallback:**
- Redis: Required for async execution as specified in D-04. Without Redis, cannot implement the async queue pattern. Must install Redis or provide docker-compose.

**Missing dependencies with fallback:**
- Redis: Can use in-memory channel queue for development/single-instance, but this is not production-ready. Fallback is acceptable for Wave 0 testing only.

**Installation guidance:**
```bash
# macOS
brew install redis
redis-server

# Docker
docker run -d -p 6379:6379 redis:7-alpine

# docker-compose.yml (for local dev)
redis:
  image: redis:7-alpine
  ports:
    - "6379:6379"
```

## Sources

### Primary (HIGH confidence)
- golang.org/x/crypto/ssh - SSH client, session execution, context support (already in project)
- github.com/redis/go-redis/v9 - Redis queue operations: LPUSH, BRPOP (verified via module listing v9.18.0)
- github.com/bwmarrin/snowflake - Snowflake ID generation (verified via module listing)

### Secondary (MEDIUM confidence)
- Go standard patterns: context.WithCancel, context.WithTimeout for cancellation
- GORM model patterns from existing codebase (models/credential.go, models/host.go)

### Tertiary (LOW confidence)
- Redis queue best practices - general knowledge, not verified against current docs

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Libraries verified via module listing
- Architecture: HIGH - Based on locked decisions in CONTEXT.md
- Pitfalls: MEDIUM - Based on common Go patterns, not project-specific testing

**Research date:** 2026-04-23
**Valid until:** 2026-05-23 (30 days for stable domain)
