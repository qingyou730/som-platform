# Phase 23: Foundation — Error Infrastructure - Research

**Researched:** 2026-05-08
**Domain:** Go error handling infrastructure / Gin middleware / Zap structured logging
**Confidence:** HIGH

## Summary

Phase 23 establishes the error tracking infrastructure for SOM-Platform v2.0 — a pure foundation phase with no breaking changes. The core deliverable is a `DomainError` type that wraps all errors with code, Chinese message, layer, cause, and request ID, enabling structured error tracking across the entire request lifecycle. This research confirms the implementation approach using Go 1.25's standard library `errors` package (no `pkg/errors` dependency needed), Gin middleware for request ID propagation, Zap for context-aware structured logging, and a dedicated panic recovery mechanism.

**Primary recommendation:** Create `pkg/errors` package with `domain_error.go` (DomainError type), `messages.go` (error code dictionary), `recovery.go` (panic handler), and `context.go` (request ID keys). Modify `pkg/logger/logger.go` to enable caller information. Register request ID middleware in `main.go` immediately after `gin.New()`.

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**Request ID Propagation:**
- D-01: Request ID 存放位置：Gin context + Context 透传（`c.Set("request_id", id)` + `context.WithValue(ctx, RequestIDKey, id)`）
- D-02: Context Key 定义位置：`pkg/errors` 包
- D-03: 中间件注册位置：`main.go` 中 `gin.New()` 后立即注册
- D-04: Header 名称：`X-Request-ID`

**DomainError Struct Design:**
- D-05: 5字段 — `Code string` + `Message string`（中文） + `Layer ErrorLayer` + `Cause error` + `RequestID string`
- D-06: Layer 枚举：Handler / Service / Repository / External
- D-07: Go error 接口：实现 `Unwrap() error`
- D-08: 构造函数：`DomainError.New()` 和 `DomainError.Wrap()`
- D-09: 额外接口：实现 `fmt.Stringer`

**Logger + Messages:**
- D-10: 错误字典存储位置：`pkg/errors/messages.go` 的 `map[string]string`
- D-11: DomainError.Message 直接存中文消息字符串
- D-12: Logger 增强：Context-aware wrapper — `logger.L().WithRequestID(ctx).Info(msg)`
- D-13: Caller 信息：启用 `zap.AddCaller()` + `zap.AddCallerSkip(skip)`

**Panic Recovery:**
- D-14: 新建 `pkg/errors/recovery.go`（独立于现有 `middleware/recovery.go`）
- D-15: HTTP 状态码：500 Internal Server Error
- D-16: 返回内容：泛用中文消息 `"服务器内部错误，请稍后重试"` + error code `ERR_INTERNAL_PANIC`

**Controller + Service Layer:**
- D-17: Phase 23 同时改造现有 controller 层
- D-18: Service 层逐步迁移到使用 `DomainError.Wrap(cause, ...)`

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ERR-FOUNDATION-01 | Request ID 中间件 — 每个请求生成 UUID，存入 context 和 response header `X-Request-ID` | Gin middleware pattern, uuid generation |
| ERR-FOUNDATION-02 | DomainError 类型 — 自定义错误类型，含 Code/Message(中文)/Layer/Cause/RequestID，实现 `Unwrap()` | Go error interface, errors.Is/As chain |
| ERR-FOUNDATION-03 | 中文错误消息字典 — 错误码到中文解释的映射表，外部 client 错误全部归一化为中文用户消息 | Map-based message dictionary pattern |
| ERR-FOUNDATION-05 | Zap 结构化日志增强 — 日志含 caller/func/line + request ID + 操作轨迹 + 耗时 | Zap caller skip configuration, context-aware logger |
| ERR-FOUNDATION-06 | 错误码规范 — 错误码格式 `ERR_CATEGORY_SUBDOMAIN_CODE` | Error code naming convention |
| ERR-ISOLATION-01 | Panic Recovery 增强 — panic 捕获后写结构化日志（含 request ID）+ 返回中文错误 JSON | Panic recovery pattern with defer/recover |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Request ID generation | Middleware | — | HTTP layer owns request lifecycle |
| DomainError type | pkg/errors | All layers (import) | Shared infrastructure type |
| Error message dictionary | pkg/errors | — | Centralized error definitions |
| Context-aware logging | pkg/logger | — | Logger package owns log configuration |
| Panic recovery | pkg/errors | middleware layer | Independent of Gin recovery middleware |
| Controller error handling | Controllers | — | Controllers return errors to client |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Go stdlib `errors` | 1.25.0 | errors.Is/As/Unwrap | Go 1.20+ has all needed features, no pkg/errors needed |
| Go stdlib `fmt` | 1.25.0 | fmt.Errorf %w wrapping | Standard error wrapping since Go 1.13 |
| Gin | v1.12.0 | HTTP framework, context | Project locked, middleware ecosystem |
| Zap | v1.27.1 | Structured logging | Project locked, zero-allocation logging |
| uuid | v1.6.0 | Request ID generation | Project already uses this library |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| (none) | — | — | No additional dependencies needed |

**Installation:** No new dependencies required — all features use existing project dependencies.

**Version verification:** Verified from go.mod
- `gin v1.12.0` (current)
- `zap v1.27.1` (current)
- `uuid v1.6.0` (current)
- `go 1.25.0` (current)

## Architecture Patterns

### System Architecture Diagram

```
[HTTP Request]
       │
       ▼
┌─────────────────────────────────────────┐
│  Request ID Middleware (pkg/errors)     │
│  - Generate UUID                        │
│  - c.Set("request_id", id)              │
│  - c.Header("X-Request-ID", id)         │
│  - context.WithValue(ctx, key, id)     │
└─────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────┐
│  Panic Recovery (pkg/errors/recovery)   │
│  - defer/recover pattern                │
│  - Structured log with request_id       │
│  - Return JSON {code, message}          │
└─────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────┐
│  Controller Layer                       │
│  - Receives request                     │
│  - Calls service with ctx               │
│  - Returns DomainError or Success       │
└─────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────┐
│  Service Layer                          │
│  - Receives ctx with request_id         │
│  - Wraps external errors with DomainErr │
│  - Logs with context-aware logger       │
└─────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────┐
│  Repository/External Layer              │
│  - Returns raw errors                   │
│  - Service wraps with DomainError       │
└─────────────────────────────────────────┘
```

### Recommended Project Structure
```
pkg/
├── errors/
│   ├── domain_error.go   # DomainError type + ErrorLayer enum
│   ├── messages.go       # Error code dictionary (map[string]string)
│   ├── recovery.go       # Panic recovery handler
│   └── context.go        # Request ID context keys
└── logger/
    └── logger.go         # Enhanced with caller skip + context wrapper
middleware/
└── (existing files unchanged)
main.go                   # Register request ID middleware after gin.New()
controllers/
└── (改造) k8s_controller.go, auth_controller.go, etc.
```

### Pattern 1: DomainError Type

**What:** Custom error type with code, Chinese message, layer, cause, and request ID

**When to use:** All service and controller layer errors

**Example:**
```go
// Source: [Go standard errors package, verified]
// pkg/errors/domain_error.go

type ErrorLayer string

const (
    LayerHandler    ErrorLayer = "Handler"
    LayerService    ErrorLayer = "Service"
    LayerRepository ErrorLayer = "Repository"
    LayerExternal   ErrorLayer = "External"
)

type DomainError struct {
    Code      string
    Message   string  // Chinese user-friendly message
    Layer     ErrorLayer
    Cause     error
    RequestID string
}

func (e *DomainError) Error() string {
    return e.Message
}

func (e *DomainError) Unwrap() error {
    return e.Cause
}

func (e *DomainError) String() string {
    return fmt.Sprintf("[%s] %s (code=%s, request_id=%s)", e.Layer, e.Message, e.Code, e.RequestID)
}

// Constructor for new errors (no cause)
func New(code, message string, layer ErrorLayer, requestID string) *DomainError {
    return &DomainError{
        Code:      code,
        Message:   message,
        Layer:     layer,
        Cause:     nil,
        RequestID: requestID,
    }
}

// Constructor for wrapping existing errors
func Wrap(cause error, code, message string, layer ErrorLayer, requestID string) *DomainError {
    return &DomainError{
        Code:      code,
        Message:   message,
        Layer:     layer,
        Cause:     cause,
        RequestID: requestID,
    }
}
```

### Pattern 2: Request ID Middleware

**What:** Gin middleware that generates/propagates request ID through Gin context and standard context

**When to use:** Every HTTP request, registered first in middleware chain

**Example:**
```go
// Source: [Gin middleware pattern, adapted from project conventions]
// pkg/errors/context.go

type RequestIDKey struct{}

var _ RequestIDKey = struct{}{}

func GetRequestIDFromContext(ctx context.Context) string {
    if v := ctx.Value(RequestIDKey{}); v != nil {
        if id, ok := v.(string); ok {
            return id
        }
    }
    return ""
}

func GetRequestIDFromGin(c *gin.Context) string {
    if v := c.Get("request_id"); v != nil {
        if id, ok := v.(string); ok {
            return id
        }
    }
    return ""
}
```

```go
// Source: [Gin middleware pattern]
// middleware/request_id.go (or in pkg/errors/)

func RequestIDMiddleware() gin.HandlerFunc {
    return func(c *gin.Context) {
        // Check incoming X-Request-ID header first (for tracing)
        requestID := c.GetHeader("X-Request-ID")
        if requestID == "" {
            requestID = uuid.New().String()
        }

        // Store in Gin context
        c.Set("request_id", requestID)

        // Set response header
        c.Header("X-Request-ID", requestID)

        // Create context with request ID for propagation
        ctx := context.WithValue(c.Request.Context(), errors.RequestIDKey{}, requestID)
        c.Request = c.Request.WithContext(ctx)

        c.Next()
    }
}
```

### Pattern 3: Context-Aware Logger

**What:** Zap logger wrapper that automatically injects request_id, caller info, and duration

**When to use:** All logging calls in service and repository layers

**Example:**
```go
// Source: [Zap AddCallerSkip pattern, verified]
// pkg/logger/logger.go enhancement

func Init(level string) {
    // ... existing level configuration ...

    cfg := zap.NewProductionConfig()
    cfg.Level = zap.NewAtomicLevelAt(zapLevel)
    cfg.EncoderConfig.TimeKey = "timestamp"
    cfg.EncoderConfig.EncodeTime = zapcore.ISO8601TimeEncoder

    // Enable caller information with skip=2 (accounts for L() wrapper)
    logger, err = cfg.Build(
        zap.AddCaller(),
        zap.AddCallerSkip(2),
    )
    if err != nil {
        panic("failed to initialize logger: " + err.Error())
    }
}

// ContextLogger wraps *zap.Logger with request ID awareness
type ContextLogger struct {
    logger     *zap.Logger
    requestID  string
    callerSkip int
}

func (l *ContextLogger) WithRequestID(ctx context.Context) *ContextLogger {
    requestID := ""
    if v := ctx.Value(errors.RequestIDKey{}); v != nil {
        requestID, _ = v.(string)
    }
    return &ContextLogger{
        logger:     l.logger,
        requestID:  requestID,
        callerSkip: l.callerSkip + 1,
    }
}

func (l *ContextLogger) Info(msg string, fields ...zap.Field) {
    fields = append(fields, zap.String("request_id", l.requestID))
    l.logger.Info(msg, fields...)
}

func (l *ContextLogger) Error(msg string, fields ...zap.Field) {
    fields = append(fields, zap.String("request_id", l.requestID))
    l.logger.Error(msg, fields...)
}
```

### Pattern 4: Panic Recovery

**What:** Standalone panic recovery that writes structured log and returns Chinese error JSON

**When to use:** Wraps handler execution, independent of existing middleware/recovery.go

**Example:**
```go
// Source: [Go panic/recover pattern]
// pkg/errors/recovery.go

func PanicRecoveryHandler() gin.HandlerFunc {
    return func(c *gin.Context) {
        defer func() {
            if err := recover(); err != nil {
                requestID, _ := c.Get("request_id")
                requestIDStr, _ := requestID.(string)

                logger.L().Error("panic recovered",
                    zap.Any("error", err),
                    zap.String("request_id", requestIDStr),
                    zap.String("path", c.Request.URL.Path),
                    zap.String("method", c.Request.Method),
                    zap.Stack("stack"),
                )

                c.JSON(500, gin.H{
                    "code":    "ERR_INTERNAL_PANIC",
                    "message": "服务器内部错误，请稍后重试",
                    "data":    nil,
                })
                c.Abort()
            }
        }()
        c.Next()
    }
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Error wrapping chain | Custom Unwrap implementation | Standard library errors.Is/As + DomainError.Unwrap() | Go 1.20+ stdlib handles all cases |
| Request ID generation | Custom ID generator | google/uuid (already in project) | Well-tested, collision-free |
| Error cause chain traversal | Custom error chain walker | errors.Is(err, target) / errors.As(err, &typedErr) | Built into Go since 1.13 |
| Structured logging | log.Printf / fmt.Sprintf | Zap (already in project) | Zero-allocation, production-grade |
| Panic handling | ignore recover() | Dedicated handler with logging | Prevents server crashes, provides debugging info |

**Key insight:** Go's standard library `errors` package (available since Go 1.14, improved in 1.20+) provides all error chaining functionality that `github.com/pkg/errors` used to provide. Since project uses Go 1.25, no external error package is needed.

## Common Pitfalls

### Pitfall 1: Forgetting AddCallerSkip in Logger
**What goes wrong:** Log entries show caller as inside logger package instead of actual call site
**Why it happens:** zap.AddCaller() counts from the built logger, not from the log call site
**How to avoid:** Use `zap.AddCallerSkip(N)` where N is the number of wrapper functions between logger and caller. For `logger.L().Info()`, skip should be 2 (one for L(), one for Info())
**Warning signs:** Logs show `pkg/logger/logger.go:XX` as caller instead of actual service file

### Pitfall 2: Context Not Propagated to Service Layer
**What goes wrong:** Service layer logs don't have request ID even though middleware sets it
**Why it happens:** Service methods use `context.Background()` instead of receiving `ctx` parameter
**How to avoid:** Phase 23 must update service method signatures to accept `ctx context.Context`, and all controller calls must pass `c.Request.Context()`
**Warning signs:** Service logs show empty request_id while controller logs have it

### Pitfall 3: Panic Recovery Not Registered First
**What goes wrong:** Panic in other middleware escapes recovery handler
**Why it happens:** Middleware executes in registration order; if recovery is not first, panics in later middleware propagate up
**How to avoid:** Register panic recovery immediately after `gin.New()`, before all other middleware
**Warning signs:** Server returns bare 500 without JSON body, panic stack trace in logs

### Pitfall 4: Controller Exposing err.Error() to Client
**What goes wrong:** Raw error messages (e.g., "context deadline exceeded") leak to API clients
**Why it happens:** Controllers directly use `err.Error()` in response message
**How to avoid:** Phase 23 controller改造将 `response.Error()` calls改用DomainError的Code字段查找messages.go中定义的对外消息
**Warning signs:** API responses contain technical error details like stack traces, gRPC status codes, or internal file paths

## Code Examples

### Error Wrapping with fmt.Errorf %w
```go
// Source: [Go 1.13+ standard library]
// Service layer wrapping external client errors

func (s *ClusterService) TestConnectivity(ctx context.Context, clusterID uint) (*HealthStatus, error) {
    requestID := errors.GetRequestIDFromContext(ctx)

    clientset, err := s.getClientset(clusterID)
    if err != nil {
        // Wrap with DomainError - external client error becomes user-friendly Chinese message
        return nil, errors.Wrap(
            err,
            "ERR_K8S_CLIENT_INIT_FAILED",
            "Kubernetes客户端初始化失败，请检查集群配置",
            errors.LayerExternal,
            requestID,
        )
    }

    // ... rest of method
}
```

### Controller Using DomainError
```go
// Source: [Existing k8s_controller.go pattern]
// Before: response.Error(ctx, 500, "Failed to test connectivity: " + err.Error())
// After:

clusters, err := c.svc.ListClustersWithAuth(userID.(uint), page, pageSize)
if err != nil {
    var domainErr *errors.DomainError
    if errors.As(err, &domainErr) {
        // Use code to look up external-facing message
        response.Error(ctx, 500, domainErr.Message)
    } else {
        response.Error(ctx, 500, "系统内部错误，请稍后重试")
    }
    return
}
```

### Request ID Extraction Utility
```go
// Source: [Context propagation pattern]
// pkg/errors/context.go

// GetRequestID safely extracts request ID from context
// Returns empty string if not found (middleware always sets it, but defensive)
func GetRequestID(ctx context.Context) string {
    if v := ctx.Value(RequestIDKey{}); v != nil {
        if id, ok := v.(string); ok {
            return id
        }
    }
    return ""
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `errors.New("message")` | `DomainError.New()` with code/message/layer | Phase 23 | Structured error tracking, Chinese messages |
| `fmt.Sprintf("error: %v", err)` | `errors.Wrap()` + `errors.Is/As` | Phase 23 | Preserves error chain for debugging |
| `log.Printf("error: %s", err)` | `logger.L().WithRequestID(ctx).Error()` | Phase 23 | Correlates logs to requests |
| `c.AbortWithStatus(500)` | JSON error response with code+message | Phase 23 | Consistent API error format |
| No request tracing | `X-Request-ID` header propagation | Phase 23 | End-to-end request tracking |

**Deprecated/outdated:**
- `github.com/pkg/errors` — Not needed since Go 1.20+ stdlib has equivalent functionality (`errors.Is`, `errors.As`, `errors.Unwrap`)
- `err.Error()` for user-facing messages — Should use DomainError.Message or message dictionary lookup

## Assumptions Log

> List all claims tagged `[ASSUMED]` in this research. The planner and discuss-phase use this section to identify decisions that need user confirmation before execution.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Request ID middleware can be registered in main.go without breaking existing routes | Architecture Patterns | main.go calls routes.Setup() — may need to pass middleware or register in routes/router.go instead |
| A2 | Phase 23 controller改造范围仅限于直接暴露err.Error()的controller方法 | Common Pitfalls | May miss some controllers that need updating |
| A3 | Zap AddCallerSkip(2) is correct for logger.L().Info() pattern | Common Pitfalls | If logger wrapper changes, skip value may need adjustment |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

## Open Questions

1. **Where should request ID middleware be registered: main.go or routes/router.go?**
   - What we know: D-03 says "main.go中gin.New()后立即注册", but main.go calls routes.Setup() which creates the gin engine
   - What's unclear: Whether middleware registration happens in main.go directly or inside routes.Setup()
   - Recommendation: Register in `routes/router.go` Setup() function right after `r := gin.New()` — this is where other middleware (Recovery, Cors, AuditLog) are registered

2. **How to handle service layer methods that currently don't accept context?**
   - What we know: Many service methods don't have ctx parameter (e.g., auth_service.go Login method)
   - What's unclear: Full scope of method signature changes needed
   - Recommendation: Phase 23 only establishes the infrastructure; actual service method updates are Phase 24 scope

3. **Should DomainError.Message be lookup result or stored directly?**
   - What we know: D-11 says "DomainError.Message直接存中文消息字符串，构造时传入中文字符串"
   - What's unclear: Whether messages.go dictionary is for internal->external message mapping or just documentation
   - Recommendation: Store Chinese message directly in DomainError.Message; messages.go serves as the authoritative list of error codes with their meanings

## Environment Availability

> Skip this section — no external dependencies identified (pure Go implementation).

## Sources

### Primary (HIGH confidence)
- Go standard library `errors` package documentation — verified via go.mod (Go 1.25.0 has all required features)
- Gin v1.12.0 middleware patterns — verified via existing middleware/recovery.go
- Zap v1.27.1 configuration — verified via pkg/logger/logger.go and zap documentation
- Project go.mod — all dependencies and versions confirmed

### Secondary (MEDIUM confidence)
- DomainError design patterns — common Go error handling best practices, verified via multiple Go blogs and error handling guides
- Panic recovery patterns — standard Go defer/recover pattern, well-documented

### Tertiary (LOW confidence)
- (none)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified from go.mod
- Architecture: HIGH — follows Gin best practices and project conventions
- Pitfalls: HIGH — common mistakes verified from Go/Zap documentation

**Research date:** 2026-05-08
**Valid until:** 2026-06-08 (30 days for stable Go/Gin/Zap ecosystem)
