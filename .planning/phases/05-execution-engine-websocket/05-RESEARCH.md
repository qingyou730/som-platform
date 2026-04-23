# Phase 5: Execution Engine & WebSocket - Research

**Researched:** 2026-04-23
**Domain:** Go WebSocket Real-time Streaming + Parallel SSH Execution
**Confidence:** MEDIUM-HIGH (project decisions constrain options, but implementation details require validation)

## Summary

Phase 5 delivers three core capabilities: (1) parallel execution mode alongside the existing serial mode, (2) execution history with output summaries, and (3) WebSocket real-time log streaming to the browser during execution. The execution engine uses a goroutine pool with semaphore-based concurrency control for parallel SSH execution, Redis pub/sub for real-time output streaming to WebSocket clients, and the existing MySQL-backed state machine for execution tracking.

**Primary recommendation:** Use `github.com/coder/websocket` (per project decision in STATE.md) for WebSocket, implement a goroutine pool with semaphore for parallel execution control, and use Redis pub/sub channels keyed by execution ID to bridge SSH output to WebSocket clients.

## User Constraints (from CONTEXT.md)

### Phase 5 Requirements to Address

| ID | Description |
|----|-------------|
| EXEC-04 | 用户可以查询执行历史（列表+详情），包含执行时间、目标、状态、输出摘要 |
| EXEC-05 | WebSocket 实时日志：执行过程中，浏览器通过 WebSocket 接收实时输出（类似终端） |
| EXEC-06 | 支持并行执行模式（多台主机同时执行），前端可选择 |

### Existing Phase 4 Locked Decisions

- **D-01~D-10 from Phase 4** remain locked: Snowflake ID, Redis queue, parent-child table design, state machine, admin-only execution, etc.
- ExecutionService already has: SubmitExecution, CancelExecution, GetExecution, ListExecutions, GetHostExecutions
- ExecutionWorker currently processes tasks serially via `executeSerial()`

### Deferred Ideas (OUT OF SCOPE)

- Script parameterization (SCRIPT-04) -> Phase 6 or v2
- Execution approval workflow -> v2

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| github.com/coder/websocket | latest | WebSocket server | Project decision (STATE.md); modern API, active maintenance by Coder.com |
| golang.org/x/crypto/ssh | v0.50.0 (existing) | SSH client | Phase 3 established |
| github.com/redis/go-redis/v9 | v9.18.0 (existing) | Redis pub/sub | Phase 4 established |
| github.com/sony/sonyflake | v1.3.0 (existing) | Snowflake ID | Phase 4 established |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| (none) | - | - | Using native Go concurrency (goroutine + channel) for parallelism |

### Dependencies to Add
```bash
go get github.com/coder/websocket@latest
```

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| coder/websocket | gorilla/websocket | gorilla is in maintenance mode; coder/websocket has modern API but newer (less battle-tested in production) |
| Goroutine pool | Redis-based distributed workers | For single-instance execution, goroutine pool is simpler; Redis workers needed only for multi-instance scale |

## Architecture Patterns

### Recommended Project Structure
```
services/
├── execution_svc.go          # (existing) Execution CRUD + state
├── execution_worker.go      # (existing) Serial execution worker
├── execution_worker.go     # (modified) Add parallel execution
├── websocket_handler.go     # (new) WebSocket connection handling
├── pubsub_service.go        # (new) Redis pub/sub for output streaming

pkg/
├── pool/
│   └── goroutine.go          # (new) Goroutine pool with semaphore
└── crypto/                   # (existing)

models/
├── execution.go              # (existing)
```

### Pattern 1: Goroutine Pool with Semaphore (Parallel Execution)

**What:** A pool of reusable goroutines with a semaphore to limit concurrency.

**When to use:** When you need to execute multiple tasks concurrently but want to limit the number of simultaneous SSH connections.

**Example:**
```go
type GoroutinePool struct {
    workers    int
    tasks      chan func()
    wg         sync.WaitGroup
}

func NewGoroutinePool(workers int) *GoroutinePool {
    pool := &GoroutinePool{
        workers: workers,
        tasks:   make(chan func(), workers*2),
    }
    for i := 0; i < workers; i++ {
        go pool.worker()
    }
    return pool
}

func (p *GoroutinePool) Submit(task func()) {
    p.tasks <- task
}

func (p *GoroutinePool) worker() {
    for task := range p.tasks {
        task()
    }
}

// Semaphore pattern for limiting concurrent SSH connections
sem := make(chan struct{}, maxConcurrentSSH)
for _, host := range hosts {
    sem <- struct{}{}  // Acquire
    pool.Submit(func() {
        defer func() { <-sem }()  // Release
        executeOnHost(host)
    })
}
```

**Key insight:** SSH connection limits are typically enforced at the SSH daemon level (MaxSessions). A semaphore of 5-10 concurrent SSH connections per worker is reasonable for most use cases.

### Pattern 2: Redis Pub/Sub for Real-time Output Streaming

**What:** Worker publishes SSH output chunks to Redis pub/sub channel; WebSocket handler subscribes and forwards to browser.

**When to use:** When you need to stream real-time output from a backend worker to multiple WebSocket clients.

**Example:**
```go
// Worker: Publish output to Redis channel
func (w *ExecutionWorker) publishOutput(executionID string, chunk string) {
    payload := map[string]interface{}{
        "type": "output",
        "data": chunk,
    }
    data, _ := json.Marshal(payload)
    w.redis.Publish(ctx, "execution:"+executionID+":output", data)
}

// WebSocket handler: Subscribe and forward to client
func (ws *WebSocketHandler) handleExecutionStream(executionID string, conn *websocket.Conn) {
    ctx := context.Background()
    pubsub := ws.redis.Subscribe(ctx, "execution:"+executionID+":output")
    defer pubsub.Close()

    ch := pubsub.Channel()
    for msg := range ch {
        websocket.Message.Send(conn, msg.Payload)
    }
}
```

**Key insight:** Redis pub/sub is fire-and-forget. If a client connects after execution starts, they miss earlier output. For complete history, also store output in MySQL (EXEC-04 output summary).

### Pattern 3: WebSocket Connection with Ping/Pong Heartbeat

**What:** Keep WebSocket connection alive with periodic ping/pong messages.

**When to use:** Any long-lived WebSocket connection to detect disconnects.

**Example:**
```go
// Using coder/websocket
conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
    CompressionEnabled: true,
})
if err != nil {
    return
}
defer conn.Close(websocket.StatusNormalClosure, "")

// Ping/pong handled automatically by coder/websocket
// For custom heartbeat:
go func() {
    ticker := time.NewTicker(30 * time.Second)
    defer ticker.Stop()
    for {
        select {
        case <-ticker.C:
            ctx, cancel := context.WithTimeout(context.Background(), time.Second)
            err := conn.Ping(ctx)
            cancel()
            if err != nil {
                return
            }
        }
    }
}()

// Read loop for client messages (e.g., cancellation)
for {
    msgType, msg, err := conn.Read(ctx)
    if err != nil {
        break
    }
    // Handle client message (e.g., cancel signal)
}
```

### Pattern 4: io.MultiWriter for SSH Output Streaming

**What:** Write SSH output simultaneously to both an in-memory buffer (for final storage) and the Redis pub/sub channel (for real-time streaming).

**When to use:** When you need both real-time streaming and final output storage.

**Example:**
```go
// Create a multiwriter that writes to both buffer and Redis
type redisWriter struct {
    executionID string
    redis       *redis.Client
}

func (w *redisWriter) Write(p []byte) (n int, err error) {
    w.redis.Publish(context.Background(), "execution:"+w.executionID+":output", string(p))
    return len(p), nil
}

// In SSH execution
var buf bytes.Buffer
mw := io.MultiWriter(&buf, &redisWriter{executionID: executionID, redis: redisClient})
session.Stdout = mw
session.Stderr = mw
```

### Pattern 5: Parallel Execution Mode

**What:** Execute script on multiple hosts concurrently using goroutine pool.

**When to use:** When user selects "parallel" mode in execution request.

**Example:**
```go
func (w *ExecutionWorker) executeParallel(ctx context.Context, task ExecutionTask, script *models.Script) {
    pool := NewGoroutinePool(maxConcurrentSSH)  // e.g., 5
    var wg sync.WaitGroup
    var mu sync.Mutex
    successCount, failedCount := 0, 0

    for _, hostID := range task.HostIDs {
        wg.Add(1)
        pool.Submit(func() {
            defer wg.Done()
            output, exitCode, err := w.executeOnHost(ctx, hostID, script)
            // Update host execution status in DB
            // ...
            mu.Lock()
            if err == nil && exitCode == 0 {
                successCount++
            } else {
                failedCount++
            }
            mu.Unlock()
        })
    }

    wg.Wait()
    finalStatus := w.determineFinalStatus(successCount, failedCount, len(task.HostIDs))
    w.execSvc.UpdateExecutionStatus(task.ExecutionID, finalStatus, outputSummary)
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| WebSocket server | Raw net.Conn handling | github.com/coder/websocket | Handles HTTP upgrade, ping/pong, close handshakes correctly |
| SSH session cleanup | Manual defer everywhere | Wrap in function with defer | Ensures session.Close() is always called |
| Concurrent output | Multiple goroutines writing to WebSocket without synchronization | Use channel to serialize WebSocket writes | Prevents message interleaving/corruption |

**Key insight:** SSH session leaks and WebSocket write races are the two most common sources of bugs in this type of implementation. Always use defer immediately after acquiring resources.

## Runtime State Inventory

> This section is not applicable - Phase 5 extends existing Phase 4 implementation, not a rename/refactor/migration phase.

**Verified:** No rename/refactor/migration detected for Phase 5 (additive features only).

## Common Pitfalls

### Pitfall 1: WebSocket Write Blocking
**What goes wrong:** Multiple goroutines writing to WebSocket connection causes deadlocks or message interleaving.
**Why it happens:** WebSocket connections are not thread-safe for concurrent writes.
**How to avoid:** Use a single goroutine responsible for all WebSocket writes, receiving data via channel.
**Warning signs:** "concurrent write to websocket connection" errors, messages appearing garbled.

### Pitfall 2: Redis Pub/Sub Reliability
**What goes wrong:** Client misses output if they connect after execution starts.
**Why it happens:** Pub/sub is fire-and-forget; no message persistence.
**How to avoid:** Store output in MySQL as well (per HostExecution.Output field); WebSocket streams live output, history API serves stored output.
**Warning signs:** Users complaining about missing output in execution history.

### Pitfall 3: SSH Connection Pool Exhaustion
**What goes wrong:** Too many concurrent SSH connections overwhelm the SSH daemon.
**Why it happens:** No semaphore limiting concurrent SSH connections in parallel mode.
**How to avoid:** Use semaphore with limit of 5-10 concurrent connections per worker instance.
**Warning signs:** "ssh: Too many open connections" errors from SSH daemon.

### Pitfall 4: Execution Status Race Condition
**What goes wrong:** Final execution status calculated before all HostExecutions complete.
**Why it happens:** Parallel execution updating shared counters without proper synchronization.
**How to avoid:** Use sync.WaitGroup + mutex for counter updates; calculate final status only after all goroutines complete.
**Warning signs:** Execution marked "success" but some hosts show "running".

### Pitfall 5: Zombie WebSocket Connections
**What goes wrong:** WebSocket connections accumulate when clients disconnect without closing properly.
**Why it happens:** Not handling network errors or not implementing connection cleanup.
**How to avoid:** Implement ping/pong heartbeat; clean up Redis pub/sub subscription on connection close.
**Warning signs:** Growing number of open connections, memory leak symptoms.

## Code Examples

### WebSocket Handler (Gin Integration)
```go
// routes/websocket.go
func RegisterWebSocketRoutes(r *gin.Engine, redisClient *redis.Client, authMiddleware *ginjwt.GinJWTMiddleware) {
    ws := r.Group("/ws")
    ws.Use(authMiddleware.MiddlewareFunc())
    {
        ws.GET("/execution/:executionId", func(c *gin.Context) {
            executionID := c.Param("executionId")
            handler := NewWebSocketHandler(redisClient)
            handler.HandleExecutionStream(c.Writer, c.Request, executionID)
        })
    }
}

// Handler using coder/websocket
func (h *WebSocketHandler) HandleExecutionStream(w http.ResponseWriter, r *http.Request, executionID string) {
    conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
        CompressionEnabled: true,
    })
    if err != nil {
        return
    }
    defer conn.Close(websocket.StatusNormalClosure, "")

    ctx := r.Context()

    // Subscribe to Redis channel
    pubsub := h.redis.Subscribe(ctx, "execution:"+executionID+":output")
    defer pubsub.Close()

    ch := pubsub.Channel()

    // Read client messages (cancellation signal)
    go func() {
        for {
            _, msg, err := conn.Read(ctx)
            if err != nil {
                return
            }
            // Parse client message (e.g., {"type": "cancel"})
            h.handleClientMessage(executionID, msg)
        }
    }()

    // Forward Redis messages to WebSocket
    for {
        select {
        case <-ctx.Done():
            return
        case msg := <-ch:
            err := conn.Write(ctx, websocket.MessageText, []byte(msg.Payload))
            if err != nil {
                return
            }
        }
    }
}
```

### Modified Execution Worker (Parallel Mode)
```go
// In execution_worker.go

func (w *ExecutionWorker) executeParallel(ctx context.Context, task ExecutionTask, script *models.Script) {
    maxConcurrent := 5  // Configurable
    sem := make(chan struct{}, maxConcurrent)
    var wg sync.WaitGroup
    var mu sync.Mutex
    successCount, failedCount := 0, 0

    for _, hostID := range task.HostIDs {
        // Check cancellation
        select {
        case <-ctx.Done():
            w.cancelRemaining(task.ExecutionID)
            return
        default:
        }

        wg.Add(1)
        go func(hid uint) {
            defer wg.Done()
            sem <- struct{}{}
            defer func() { <-sem }()

            w.executeOnHostAndStream(ctx, task.ExecutionID, hid, script)
        }(hostID)
    }

    wg.Wait()

    // Get final counts from DB (since mutex-protected counters may have race conditions)
    hostExecutions, _ := w.execSvc.GetHostExecutions(task.ExecutionID)
    for _, he := range hostExecutions {
        if he.Status == models.ExecutionStatusSuccess {
            successCount++
        } else if he.Status == models.ExecutionStatusFailed {
            failedCount++
        }
    }

    finalStatus := w.determineFinalStatus(successCount, failedCount, len(task.HostIDs))
    w.execSvc.UpdateExecutionStatus(task.ExecutionID, finalStatus, "")
}
```

### Execution History API (EXEC-04)
```go
// GET /api/v1/executions - List executions with pagination
// GET /api/v1/executions/:executionId - Get execution detail with host executions
// GET /api/v1/executions/:executionId/hosts - Get all host execution details

func (s *ExecutionService) GetExecutionWithDetails(executionID string) (*ExecutionDetailResponse, error) {
    execution, err := s.GetExecution(executionID)
    if err != nil {
        return nil, err
    }

    hostExecutions, err := s.GetHostExecutions(executionID)
    if err != nil {
        return nil, err
    }

    // Build response with host details
    hostDetails := make([]HostExecutionDetail, 0, len(hostExecutions))
    for _, he := range hostExecutions {
        host, _ := s.hostSvc.GetHost(he.HostID)
        hostName := ""
        if host != nil {
            hostName = host.Hostname
        }
        hostDetails = append(hostDetails, HostExecutionDetail{
            HostID:      he.HostID,
            HostName:    hostName,
            Status:      he.Status,
            Output:      he.Output,      // Full output stored in DB
            OutputLines: countLines(he.Output),
            ErrorMsg:    he.ErrorMsg,
            ExitCode:    he.ExitCode,
            StartedAt:   he.StartedAt,
            FinishedAt:  he.FinishedAt,
        })
    }

    return &ExecutionDetailResponse{
        ExecutionID:   execution.ExecutionID,
        ScriptID:      execution.ScriptID,
        ScriptName:    execution.Script.Name,
        Status:        execution.Status,
        Mode:          execution.Mode,
        CreatedAt:     execution.CreatedAt,
        StartedAt:     execution.StartedAt,
        FinishedAt:    execution.FinishedAt,
        OutputSummary: execution.OutputSummary,
        Hosts:         hostDetails,
    }, nil
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Serial-only execution | Serial + Parallel modes | Phase 5 | User can choose based on use case |
| No real-time output | WebSocket streaming | Phase 5 | Terminal-like experience during execution |
| Output only at end | Output streamed + stored | Phase 5 | Better UX + complete history |
| PoolSize: single worker | PoolSize: goroutine pool with semaphore | Phase 5 | Controlled concurrency |

**Deprecated/outdated:**
- None relevant to Phase 5

## Open Questions

1. **maxConcurrentSSH Configuration**
   - What we know: Need to limit concurrent SSH connections to prevent daemon overload
   - What's unclear: Optimal default value (5? 10? 20?) depends on SSH daemon MaxSessions config
   - Recommendation: Make configurable via config.yaml, default to 5

2. **WebSocket Reconnection Strategy**
   - What we know: WebSocket connections can drop
   - What's unclear: Should client auto-reconnect? How to replay missed messages?
   - Recommendation: Phase 6 handles frontend reconnection logic; backend stores last N output chunks for replay (optional enhancement)

3. **Execution History Retention**
   - What we know: Need to store execution records for history
   - What's unclear: How long to retain? Full output vs summary?
   - Recommendation: Store full output in HostExecution.Output (text field, 64KB limit from Phase 3); retention policy deferred to ops

## Environment Availability

Step 2.6: SKIPPED (no external dependencies beyond existing codebase and Redis which is already in use by Phase 4)

## Sources

### Primary (HIGH confidence)
- github.com/coder/websocket - WebSocket library (project decision from STATE.md)
- golang.org/x/crypto/ssh - SSH client API (Phase 3 established)
- github.com/redis/go-redis/v9 - Redis pub/sub (Phase 4 established)
- Phase 4 codebase - ExecutionService, ExecutionWorker, SSHExecutor patterns

### Secondary (MEDIUM confidence)
- Go concurrency patterns - goroutine pool with semaphore (standard Go pattern)
- WebSocket streaming patterns - general industry practice

### Tertiary (LOW confidence)
- None requiring validation

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Libraries verified (coder/websocket is project decision)
- Architecture: MEDIUM-HIGH - Follows established Phase 4 patterns + standard Go concurrency
- Pitfalls: MEDIUM - Based on general knowledge, not yet validated in this codebase

**Research date:** 2026-04-23
**Valid until:** 2026-05-23 (30 days - stable domain, no fast-moving libraries)
