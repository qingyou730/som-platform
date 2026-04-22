# Architecture Research: Automation Execution Engine

**Domain:** SSH Remote Execution + WebSocket Log Streaming
**Researched:** 2026-04-22
**Confidence:** MEDIUM (based on Go standard library patterns, verified via codebase conventions)

## Executive Summary

v1.1 adds automation execution capabilities to SOM-Platform, enabling SSH credential management, remote script execution, and real-time log streaming via WebSocket. The architecture follows existing patterns (MVC, service layer, GORM models) while introducing new components for async job execution and encrypted credential storage.

## System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           Frontend (React)                                │
├─────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐     │
│  │ Credentials │  │  SSH Hosts  │  │   Scripts   │  │ Executions  │     │
│  │    Page     │  │    Page     │  │    Page     │  │    Page     │     │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘     │
│         │                │                │                │             │
│  ┌──────┴────────────────┴────────────────┴────────────────┴──────┐     │
│  │                    TanStack Query / Zustand                     │     │
│  └──────────────────────────────────────────────────────────────────┘     │
│                                    │                                      │
├────────────────────────────────────┼────────────────────────────────────┤
│                           API Gateway (Gin)                              │
│  ┌──────────────────────────────┐  │  ┌──────────────────────────────┐  │
│  │  JWT Auth + Casbin RBAC      │  │  │  /api/v1/credentials         │  │
│  │  Audit Log Middleware        │◄─┼──┤  /api/v1/ssh-hosts           │  │
│  └──────────────────────────────┘  │  │  /api/v1/scripts             │  │
│                                    │  │  /api/v1/executions          │  │
│                                    │  │  /ws/execution/{id}          │  │
├────────────────────────────────────┼────────────────────────────────────┤
│                           Service Layer                                  │
│  ┌──────────────┐  ┌──────────────┐  │  ┌────────────────────────────┐  │
│  │ SSHCredential│  │   SSHHost   │  │  │    ExecutionService       │  │
│  │   Service    │  │   Service   │  │  │  - async job management   │  │
│  └──────┬───────┘  └──────┬───────┘  │  │  - WebSocket hub          │  │
│         │                  │          │  └─────────────┬────────────┘  │
│  ┌──────┴───────┐  ┌──────┴───────┐  │                │                │
│  │  Credential  │  │   Host       │  │  ┌──────────────┴──────────────┐  │
│  │   Model     │  │   Model      │  │  │      SSHExecutor            │  │
│  └─────────────┘  └───────────────┘  │  │  - golang.org/x/crypto/ssh │  │
│                                    │  └──────────────┬──────────────┘  │
│  ┌──────────────┐  ┌──────────────┐  │                │                │
│  │   Script     │  │  Execution    │  │                ▼                │
│  │   Model      │  │   Record      │  │         ┌────────────┐          │
│  └──────────────┘  └───────────────┘  │         │   Remote   │          │
│                                        │         │   Hosts    │          │
├────────────────────────────────────────┴──────────┴────────────┴─────────┤
│                           Data Layer (MySQL 8.0)                          │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐ │
│  │ credentials  │  │  ssh_hosts   │  │   scripts    │  │ executions  │ │
│  └──────────────┘  └──────────────┘  └──────────────┘  └─────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                     WebSocket Layer (coder/websocket)                    │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                     ExecutionHub                                 │   │
│  │  - manages concurrent WebSocket connections                     │   │
│  │  - routes execution logs to correct subscriber                 │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                    ▲                                      │
│                    ┌──────────────┴──────────────┐                      │
│                    │   /ws/execution/{execID}    │                      │
│                    └─────────────────────────────┘                      │
└─────────────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| SSHCredentialService | CRUD for credentials, AES-256-GCM encryption/decryption | Service layer, key from config |
| SSHHostService | CRUD for hosts, connection testing on save | Service layer, `ssh.Dial` to test |
| ScriptService | CRUD for scripts, interpreter validation | Service layer, validates `#!/` interpreter |
| ExecutionService | Job queue, goroutine pool management, orchestration | Service layer, bounded worker pool |
| SSHExecutor | SSH connection, session creation, command execution | `golang.org/x/crypto/ssh` wrapper |
| ExecutionHub | WebSocket connection lifecycle, log routing | `pkg/ws/hub.go`, channel-based |
| WebSocketHandler | HTTP upgrade, JWT validation via query param | Gin route handler |

## Recommended Project Structure

```
services/
├── credential_service.go    # SSH credential CRUD + AES encryption
├── ssh_host_service.go     # SSH host CRUD + connection test
├── script_service.go       # Script CRUD + validation
└── execution_service.go    # Job queue + orchestration

controllers/
├── credential_controller.go   # HTTP handlers for credentials
├── ssh_host_controller.go      # HTTP handlers for hosts
├── script_controller.go       # HTTP handlers for scripts
├── execution_controller.go    # HTTP handlers for executions
└── ws_execution_controller.go # WebSocket handler for logs

models/
├── credential.go    # SSHCredential model (encrypted fields)
├── ssh_host.go      # SSHHost model
├── script.go        # Script model
└── execution.go     # ExecutionRecord model

routes/
├── execution_routes.go  # All execution-related routes
└── router.go           # Existing, add execution routes here

pkg/
├── ssh/               # SSH utilities (new)
│   ├── client.go      # SSH client wrapper with connection pool
│   └── executor.go    # Command executor with log streaming
├── crypto/            # Encryption utilities (new)
│   └── encrypt.go     # AES-256-GCM helpers
└── ws/                # WebSocket utilities (new)
    └── hub.go         # ExecutionHub for log streaming
```

### Structure Rationale

- **services/**: Follows existing pattern (`services/auth_service.go`)
- **pkg/ssh/**: Isolates `golang.org/x/crypto/ssh` complexity from business logic
- **pkg/crypto/**: Centralized encryption, follows DRY
- **pkg/ws/**: WebSocket hub mirrors `services/sse_service.go` patterns
- **models/**: GORM patterns from `models/server.go`

## New Models

### Credential Model

```go
// models/credential.go
type SSHCredential struct {
    ID           uint           `gorm:"primaryKey" json:"id"`
    Name         string         `gorm:"type:varchar(100);not null" json:"name"`
    Type         string         `gorm:"type:enum('password','private_key');not null" json:"type"`
    EncryptedData []byte        `gorm:"type:blob;not null" json:"-"` // AES-256-GCM encrypted
    PublicData   string         `gorm:"type:varchar(255)" json:"publicData,omitempty"` // username or public key fingerprint
    UserID       uint           `gorm:"not null;index" json:"userId"`
    CreatedAt    time.Time      `json:"createdAt"`
    UpdatedAt    time.Time      `json:"updatedAt"`
    DeletedAt    gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### SSH Host Model

```go
// models/ssh_host.go
type SSHHost struct {
    ID            uint           `gorm:"primaryKey" json:"id"`
    Name          string         `gorm:"type:varchar(100);not null" json:"name"`
    Host          string         `gorm:"type:varchar(255);not null" json:"host"`
    Port          int            `gorm:"default:22" json:"port"`
    CredentialID  uint           `gorm:"not null" json:"credentialId"`
    Credential    SSHCredential  `gorm:"foreignKey:CredentialID" json:"-"`
    Tags          StringArray    `gorm:"type:json" json:"tags"`
    LastTestedAt  *time.Time     `json:"lastTestedAt"`
    LastTestResult string        `gorm:"type:enum('success','failed','untested');default:'untested'" json:"lastTestResult"`
    CreatedAt     time.Time      `json:"createdAt"`
    UpdatedAt     time.Time      `json:"updatedAt"`
    DeletedAt     gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### Script Model

```go
// models/script.go
type Script struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(100);not null" json:"name"`
    Description string         `gorm:"type:text" json:"description"`
    Interpreter string         `gorm:"type:varchar(50);not null;default:'bash'" json:"interpreter"` // bash, python, powershell
    Content     string         `gorm:"type:longtext;not null" json:"content"`
    Parameters  StringArray    `gorm:"type:json" json:"parameters,omitempty"` // ["server_id", "action"]
    UserID      uint           `gorm:"not null;index" json:"userId"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### Execution Record Model

```go
// models/execution.go
type Execution struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    ScriptID    uint           `gorm:"not null" json:"scriptId"`
    Script      Script         `gorm:"foreignKey:ScriptID" json:"-"`
    HostIDs     StringArray    `gorm:"type:json;not null" json:"hostIds"` // []uint
    Status      string         `gorm:"type:enum('pending','running','completed','failed','cancelled');default:'pending'" json:"status"`
    Parameters  StringArray    `gorm:"type:json" json:"parameters,omitempty"` // runtime values
    Results     StringArray    `gorm:"type:json" json:"results,omitempty"` // per-host results
    StartedAt   *time.Time     `json:"startedAt"`
    FinishedAt  *time.Time     `json:"finishedAt"`
    TotalHosts  int            `gorm:"not null" json:"totalHosts"`
    SuccessCount int           `gorm:"default:0" json:"successCount"`
    FailedCount  int           `gorm:"default:0" json:"failedCount"`
    UserID      uint           `gorm:"not null;index" json:"userId"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}
```

## Data Flow

### Request Flow: Create and Execute Script

```
[User clicks "Execute"]
    │
    ▼
[ExecutionPage] ─── POST /api/v1/executions
    │
    ▼
[JWT Auth Middleware] ─── Validates token
    │
    ▼
[Casbin RBAC Middleware] ─── Checks "admin" role for execution
    │
    ▼
[ExecutionController.Create] ─── Validates request
    │
    ▼
[ExecutionService.Create] ─── Creates ExecutionRecord (status: pending)
    │
    ▼
[Response: 202 Accepted] ◄── Returns {execId: "xxx"}
    │
    ▼
[Background: ExecutionService.Run] ─── Picks up job from queue
    │
    ├──> [SSHExecutor.Connect] ─── Uses credential + host from DB
    │       │
    │       ▼
    │   [Decrypt credential] ─── AES-256-GCM decryption
    │       │
    │       ▼
    │   [ssh.Dial] ─── TCP to host:port
    │
    ├──> [SSHExecutor.Execute] ─── Runs script with parameters
    │       │
    │       ▼
    │   [LogWriter] ─── Writes to ExecutionHub
    │       │
    │       ▼
    │   [WebSocket] ─── Pushes to /ws/execution/{execID}
    │
    ├──> [Update ExecutionRecord] ─── status: completed/failed
    │
    └──> [ExecutionHub.Unsubscribe] ─── Cleanup WebSocket
```

### WebSocket Log Streaming Flow

```
[Frontend connects] ─── GET /ws/execution/{execID}?token={jwt}
    │
    ▼
[WebSocket Upgrade Handler] ─── Validates JWT from query param
    │
    ▼
[ExecutionHub.Subscribe] ─── Registers connection for execID
    │
    ▼
[Background: SSHExecutor.Execute] ─── Running script on remote host
    │
    │   stdout/stderr ──► LogWriter ──► ExecutionHub.Broadcast
    │
    ▼
[Frontend WebSocket.onmessage] ─── Receives log chunks
    │
    ▼
[LogTerminal Component] ─── Appends to terminal display
    │
    ▼
[On completion/failure] ─── ExecutionHub.Unsubscribe ─── Connection closed
```

## Architectural Patterns

### Pattern 1: Async Job Execution with Worker Pool

**What:** Execute SSH commands asynchronously using bounded goroutine pool
**When:** When executions may take time and blocking HTTP is unacceptable
**Trade-offs:** + Responsive API, + Backpressure, - Complexity

```go
// pkg/ssh/executor.go
type Executor struct {
    pool   chan struct{}  // semaphore for concurrency control
    client *ssh.Client
}

func (e *Executor) Execute(ctx context.Context, cmd string, logChan chan<- string) error {
    select {
    case e.pool <- struct{}{}:
    case <-ctx.Done():
        return ctx.Err()
    }
    defer func() { <-e.pool }()

    session, err := e.client.NewSession()
    if err != nil {
        return err
    }
    defer session.Close()

    session.Stdout = &logWriter{logChan}
    session.Stderr = &logWriter{logChan}
    return session.Run(cmd)
}
```

### Pattern 2: WebSocket Hub for Log Streaming

**What:** Central hub manages WebSocket connections per execution
**When:** Multiple concurrent executions needing real-time logs
**Trade-offs:** + Clean lifecycle, + Easy broadcast, - Single point

```go
// pkg/ws/hub.go
type ExecutionHub struct {
    subscribers map[string]map[*websocket.Conn]bool
    register    chan *Subscription
    unregister  chan string
    broadcast   chan *LogMessage
    mu          sync.RWMutex
}

func (h *ExecutionHub) Broadcast(execID string, message string) {
    h.broadcast <- &LogMessage{ExecID: execID, Content: message}
}
```

### Pattern 3: Encrypted Credential Storage

**What:** AES-256-GCM encryption for sensitive data at rest
**When:** Storing SSH passwords or private keys
**Trade-offs:** + Data protected, - Key management, - CPU overhead

```go
// pkg/crypto/encrypt.go
func Encrypt(plaintext, key []byte) ([]byte, error) {
    block, err := aes.NewCipher(key)
    if err != nil {
        return nil, err
    }
    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return nil, err
    }
    nonce := make([]byte, gcm.NonceSize())
    io.ReadFull(rand.Reader, nonce)
    return gcm.Seal(nonce, nonce, plaintext, nil), nil
}
```

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|-------------------------|
| 0-50 concurrent | Single executor pool (10-20 workers) |
| 50-200 concurrent | Per-user execution limits, Redis for hub state |
| 200+ concurrent | Sharded hubs, job queue (Kafka/Redis) |

### Scaling Priorities

1. **First bottleneck:** SSH connection pool exhaustion
   - Fix: Connection pooling with max limits per host
2. **Second bottleneck:** WebSocket hub memory
   - Fix: Limit subscriptions per user, TTL for stale connections

## Anti-Patterns

### Anti-Pattern 1: Plain Text Credential Storage

**What:** Base64 or plain text SSH keys/passwords
**Why wrong:** DB breach exposes all credentials
**Instead:** AES-256-GCM with env-derived key

### Anti-Pattern 2: Synchronous SSH in HTTP Handler

**What:** Block request until SSH completes
**Why wrong:** HTTP timeout, connection exhaustion
**Instead:** Async with job ID, WebSocket for logs

### Anti-Pattern 3: No Execution Timeout

**What:** SSH without context timeout
**Why wrong:** Orphaned executions, resource exhaustion
**Instead:** Context with timeout, cleanup goroutines

### Anti-Pattern 4: Global Log Broadcast

**What:** Single channel for all execution logs
**Why wrong:** Security risk, bandwidth waste
**Instead:** Execution ID keyed subscriptions, user validation

## Integration Points

### External Services

| Service | Pattern | Notes |
|---------|---------|-------|
| SSH Hosts | Direct TCP/22 | `golang.org/x/crypto/ssh` |
| WebSocket | Native upgrade | JWT via query param |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| Controller -> Service | Direct call | Same as `controllers/` -> `services/` |
| Service -> SSH Executor | Interface | Enables mocking |
| Execution -> WebSocket Hub | Channel | Pub/sub pattern |

### Integration with Existing Codebase

**Follow existing patterns:**
- Routes: `RegisterExecutionRoutes(v1, jwtMiddleware)` in `routes/router.go`
- Response: `response.Success(c, data)` / `response.Error(c, code, msg)`
- Models: GORM tags, `TableName()` method
- Services: `NewXxxService(db *gorm.DB) *XxxService`
- Middleware: `c.Get("userId")` for JWT claims

**Modified components:**
- `routes/router.go`: Add execution routes
- `middleware/casbin.go`: Add execution permissions
- `services/sse_service.go`: Unchanged (SSE for alerts, WS for logs)

## Suggested Build Order

```
Phase 1: Data Models & Encryption
  ├── models/credential.go, ssh_host.go, script.go, execution.go
  ├── pkg/crypto/encrypt.go
  └── AutoMigrate in models/init.go

Phase 2: Service Layer (CRUD + SSH Client)
  ├── services/credential_service.go
  ├── services/ssh_host_service.go (+ connection test)
  ├── services/script_service.go
  ├── pkg/ssh/client.go, executor.go
  └── Unit tests with mocked SSH

Phase 3: Execution Engine
  ├── services/execution_service.go (job queue, worker pool)
  ├── pkg/ws/hub.go
  ├── controllers/execution_controller.go
  └── controllers/ws_execution_controller.go

Phase 4: Frontend + Integration
  ├── React pages for credentials, hosts, scripts, executions
  ├── TanStack Query hooks
  ├── Zustand execution store
  ├── WebSocket client for log streaming
  └── End-to-end tests
```

## Sources

- `golang.org/x/crypto/ssh` - SSH client implementation
- `github.com/coder/websocket` - Recommended WebSocket (per CLAUDE.md)
- Project conventions from `.planning/PROJECT.md`
- `services/sse_service.go` - Real-time pattern reference
- `models/server.go` - Model structure reference

---
*Architecture research for: Automation Execution Engine*
*Researched: 2026-04-22*
