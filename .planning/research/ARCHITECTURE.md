# Architecture Research: Full-Chain Error Tracking + Structured Logging

**Domain:** Go/Gin REST API — layered architecture with external client integration
**Project:** SOM-Platform v2.0
**Researched:** 2026-05-08
**Confidence:** HIGH

---

## Executive Summary

当前平台的错误处理处于"无结构、无链路、无上下文"的初级阶段：每个错误只是 `%w` 包装后向上冒泡，日志散乱，外部 client 错误未归一化，request ID 不存在，全链路追踪无从谈起。

本次增强需要新增 **1 个 error 包**（结构化错误类型）、**1 个 request ID 中间件**、**1 个 logging 中间件**、**1 个 external error wrapper 包**，并修改 **4 层现有代码**（middleware/recovery、controllers、services、response），同时引入 **circuit breaker 集成**。

**关键约束：可用性第一**，所有改动必须向后兼容。

---

## System Overview (Current)

```
┌─────────────────────────────────────────────────────────────┐
│                     HTTP Layer (Gin)                         │
│  Recovery → CORS → JWT → AuditLog → [Route Handlers]          │
├─────────────────────────────────────────────────────────────┤
│                    Controllers Layer                         │
│  WorkloadController / K8sController / AuthController ...     │
│  Thin: parse params → call service → response.Error/Success  │
├─────────────────────────────────────────────────────────────┤
│                     Services Layer                           │
│  WorkloadService / AuthService / ExecutionService ...        │
│  Business logic, external client calls, GORM ops             │
│  Errors wrapped with fmt.Errorf("...: %w", err)             │
├─────────────────────────────────────────────────────────────┤
│    Repositories          │        External Clients           │
│    (GORM models)        │   client-go / prometheus /        │
│    Direct DB ops        │   SSH executor / Redis            │
└──────────────────────────┴─────────────────────────────────┘
```

### Current Error Flow

```
HTTP Request
    ↓
Recovery middleware (panic only, no structured log)
    ↓
Controller.method(ctx)
    ↓
svc.DoSomething(ctx, args)  // fmt.Errorf("doing X: %w", err)
    ↓
repo.Find(ctx, id)         // GORM returns raw error
    OR
k8sClient.Pods(ns).Get()  // client-go returns raw error
    ↓
response.Error(ctx, 500, "doing X: original error")  // error string in HTTP body
```

**Problems:**
1. No request ID — log entries cannot be correlated across layers
2. No caller info (func/line) — cannot trace where error originated
3. External client errors (K8s/Prometheus/SSH) not wrapped — no distinction between internal and external failures
4. `response.Error` loses structured information — only string message
5. No fault isolation — one K8s timeout can crash the request
6. Audit log runs in goroutine, errors silently lost

---

## Recommended Architecture (After Enhancement)

```
┌─────────────────────────────────────────────────────────────┐
│              NEW: RequestID Middleware (first)               │
│  Generates UUID, sets c.Set("requestID", id), response hdr  │
├─────────────────────────────────────────────────────────────┤
│                     HTTP Layer (Gin)                        │
│  RequestID → Recovery → CORS → JWT → AuditLog → [Handlers]  │
├─────────────────────────────────────────────────────────────┤
│           NEW: Logging Middleware (wraps handlers)           │
│  Logs: request ID / method / path / status / duration /     │
│        caller func / file:line at each layer boundary       │
├─────────────────────────────────────────────────────────────┤
│                    Controllers Layer                        │
│  Thin: parse params → call service → response.Error/Success  │
│  MODIFIED: response.Error includes requestID from context    │
├─────────────────────────────────────────────────────────────┤
│           NEW: pkg/apperrors (structured errors)            │
│  AppError{layer, operation, message, cause, requestID,       │
│           stack, details} with Wrap() and WithRequestID()   │
├─────────────────────────────────────────────────────────────┤
│                     Services Layer                          │
│  MODIFIED: use apperrors.Wrap(err, layer, op)              │
│  MODIFIED: external client calls wrapped by client wrappers │
├─────────────────────────────────────────────────────────────┤
│  NEW: pkg/k8serrors    │  NEW: pkg/exterrors               │
│  K8s error normalizer │  Prometheus/SSH/Redis normalizer    │
├─────────────────────────────────────────────────────────────┤
│    Repositories          │        External Clients          │
│    MODIFIED: errors    │   Wrapped by client wrappers      │
│    wrapped with        │   circuit breaker integrated      │
│    apperrors           │                                  │
└─────────────────────────┴─────────────────────────────────┘
```

---

## Layer-by-Layer Integration Strategy

### Layer 1: NEW — `pkg/apperrors` (Core Error Type)

**New file:** `pkg/apperrors/errors.go`

```go
package apperrors

import (
    "errors"
    "fmt"
    "runtime/debug"
)

type Layer string

const (
    LayerHTTP     Layer = "http"
    LayerService  Layer = "service"
    LayerRepo     Layer = "repository"
    LayerExternal Layer = "external"
)

type AppError struct {
    Layer     Layer
    Operation string
    Message   string
    Cause     error
    RequestID string
    Stack     string
    Details   []Field
}

type Field struct {
    Key   string
    Value string
}

func (e *AppError) Error() string {
    return fmt.Sprintf("[%s] %s: %s", e.Layer, e.Operation, e.Message)
}

func (e *AppError) Unwrap() error { return e.Cause }

// Wrap creates an AppError from an existing error.
// Captures stack trace at call site.
func Wrap(err error, layer Layer, operation string, message string) *AppError {
    if err == nil {
        return nil
    }
    return &AppError{
        Layer:     layer,
        Operation: operation,
        Message:   message,
        Cause:     err,
        Stack:     string(debug.Stack()),
        Details:   []Field{},
    }
}

// NewExternalError creates an AppError for external client failures.
// Use for K8s/Prometheus/SSH/Redis errors.
func NewExternalError(operation string, cause error) *AppError {
    return &AppError{
        Layer:     LayerExternal,
        Operation: operation,
        Message:   "external service error",
        Cause:     cause,
        Stack:     string(debug.Stack()),
        Details:   []Field{},
    }
}

// NewNotFoundError creates an AppError for not-found errors.
func NewNotFoundError(resource string, id interface{}) *AppError {
    return &AppError{
        Layer:     LayerRepo,
        Operation: "Find",
        Message:   fmt.Sprintf("%s not found: %v", resource, id),
        Cause:     nil,
        Details:   []Field{},
    }
}

func (e *AppError) WithRequestID(id string) *AppError {
    e.RequestID = id
    return e
}

func (e *AppError) WithDetail(key, value string) *AppError {
    e.Details = append(e.Details, Field{Key: key, Value: value})
    return e
}

// IsExternalError checks if error is from external client (for circuit breaker).
func IsExternalError(err error) bool {
    var appErr *AppError
    if errors.As(err, &appErr) {
        return appErr.Layer == LayerExternal
    }
    return false
}
```

**Confidence:** HIGH — standard Go error wrapping pattern, no library needed.

---

### Layer 2: NEW — Request ID Middleware

**New file:** `middleware/requestid.go`

```go
package middleware

import (
    "github.com/gin-gonic/gin"
    "github.com/google/uuid"
)

func RequestID() gin.HandlerFunc {
    return func(c *gin.Context) {
        // Check for incoming request ID header first (for distributed tracing)
        requestID := c.GetHeader("X-Request-ID")
        if requestID == "" {
            requestID = uuid.New().String()
        }

        // Set in context for propagation
        c.Set("requestID", requestID)

        // Set in response header for client correlation
        c.Header("X-Request-ID", requestID)

        c.Next()
    }
}
```

**Changes to `routes/router.go`:**
- Add `middleware.RequestID()` as the **first** middleware in the chain (before Recovery)

**Confidence:** HIGH — standard practice, no complexity.

---

### Layer 3: NEW — Logging Middleware

**New file:** `middleware/logging.go`

```go
package middleware

import (
    "strconv"
    "time"

    "github.com/gin-gonic/gin"
    "go.uber.org/zap"
)

func StructuredLogger(logger *zap.Logger) gin.HandlerFunc {
    return func(c *gin.Context) {
        start := time.Now()
        path := c.Request.URL.Path
        query := c.Request.URL.RawQuery

        // Process request
        c.Next()

        // Extract request ID (may be set by RequestID middleware)
        requestID, _ := c.Get("requestID")
        reqIDStr, _ := requestID.(string)

        // Get user ID if authenticated
        userID, _ := c.Get("userId")
        uidStr := ""
        if uid, ok := userID.(uint); ok {
            uidStr = strconv.FormatUint(uint64(uid), 10)
        }

        // Log with structured fields
        logger.Info("http request",
            zap.String("requestID", reqIDStr),
            zap.String("method", c.Request.Method),
            zap.String("path", path),
            zap.String("query", query),
            zap.Int("status", c.Writer.Status()),
            zap.Duration("latency", time.Since(start)),
            zap.String("clientIP", c.ClientIP()),
            zap.String("userId", uidStr),
            zap.String("caller", c.HandlerName()),
        )
    }
}
```

**Changes to `routes/router.go`:**
- Replace plain `gin.New()` with `gin.New()` + `Use(middleware.StructuredLogger(logger.L()))`

**Changes to `pkg/logger/logger.go`:**
- Enhance init to include `zap.AddCallerSkip(1)` and `zap.AddStacktrace(zapcore.ErrorLevel)` for proper caller attribution in wrapped logging calls

**Confidence:** HIGH — standard Zap HTTP logging middleware.

---

### Layer 4: MODIFY — `middleware/recovery.go`

**Current state:** Logs panic with stack trace, returns 500 JSON.

**Changes:**
```go
func Recovery() gin.HandlerFunc {
    return func(c *gin.Context) {
        defer func() {
            if err := recover(); err != nil {
                requestID, _ := c.Get("requestID")
                reqID, _ := requestID.(string)

                logger.L().Error("panic recovered",
                    zap.String("requestID", reqID),
                    zap.Any("error", err),
                    zap.String("path", c.Request.URL.Path),
                    zap.String("method", c.Request.Method),
                    zap.String("stack", string(debug.Stack())),
                )

                // Include request ID in error response
                response.Error(c, 500, "internal server error", reqID)
                c.Abort()
            }
        }()
        c.Next()
    }
}
```

**Confidence:** HIGH — minimal change.

---

### Layer 5: MODIFY — `pkg/response/response.go`

**Current state:** `Error(c, httpCode, message)` — no request ID.

**Changes:**
```go
package response

import (
    "fmt"
    "net/http"

    "github.com/gin-gonic/gin"
)

func Success(c *gin.Context, data interface{}) {
    requestID, _ := c.Get("requestID")
    reqID, _ := requestID.(string)

    c.JSON(http.StatusOK, gin.H{
        "code":      0,
        "message":   "success",
        "data":      data,
        "requestId": reqID,
    })
}

func Error(c *gin.Context, httpCode int, message string, args ...interface{}) {
    requestID, _ := c.Get("requestID")
    reqID, _ := requestID.(string)

    // Support format string
    finalMessage := message
    if len(args) > 0 {
        finalMessage = fmt.Sprintf(message, args...)
    }

    c.JSON(httpCode, gin.H{
        "code":      httpCode,
        "message":   finalMessage,
        "data":      nil,
        "requestId": reqID,
    })
}

// ErrorWithDetails sends error with structured details (for validation errors, etc.)
func ErrorWithDetails(c *gin.Context, httpCode int, message string, details interface{}) {
    requestID, _ := c.Get("requestID")
    reqID, _ := requestID.(string)

    c.JSON(httpCode, gin.H{
        "code":      httpCode,
        "message":   message,
        "data":      details,
        "requestId": reqID,
    })
}
```

**Breaking change:** `Error` signature changed. **All controller calls** must be updated.

**Confidence:** HIGH — straightforward change, affects all controllers.

---

### Layer 6: MODIFY — Controllers

**Pattern change:** Every controller method needs to:
1. Extract `requestID` from context
2. Pass `requestID` to service methods (via context or direct param)
3. Handle `*apperrors.AppError` specially (log details, return appropriate HTTP status)

**Example change for `controllers/workload_controller.go`:**

```go
// Before:
func (c *WorkloadController) ListPods(ctx *gin.Context) {
    pods, err := c.svc.ListPods(clusterID, namespace, limit, continueToken, fieldSelector, labelSelector)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "failed to list pods: "+err.Error())
        return
    }
    response.Success(ctx, pods)
}

// After:
func (c *WorkloadController) ListPods(ctx *gin.Context) {
    requestID, _ := ctx.Get("requestID")
    reqID := requestID.(string)

    pods, err := c.svc.ListPods(ctx, clusterID, namespace, limit, continueToken, fieldSelector, labelSelector)
    if err != nil {
        // Log full error details
        if appErr, ok := err.(*apperrors.AppError); ok {
            logger.L().Error("ListPods failed",
                zap.String("requestID", reqID),
                zap.String("layer", string(appErr.Layer)),
                zap.String("operation", appErr.Operation),
                zap.String("cause", appErr.Cause.Error()),
                zap.Any("details", appErr.Details),
            )

            // External errors get 502 Bad Gateway
            if appErr.Layer == apperrors.LayerExternal {
                response.ErrorWithDetails(ctx, 502, appErr.Message, map[string]interface{}{
                    "originalError": appErr.Cause.Error(),
                })
                return
            }
        } else {
            logger.L().Error("ListPods unexpected error",
                zap.String("requestID", reqID),
                zap.Error(err),
            )
        }

        response.Error(ctx, http.StatusInternalServerError, "failed to list pods")
        return
    }
    response.Success(ctx, pods)
}
```

**Scale of changes:**
- ~15 controller files
- ~60 handler methods
- Each method needs error handling update

**Confidence:** MEDIUM — many files, but pattern is repetitive. Consider code generation or shared helper.

---

### Layer 7: NEW — External Client Error Wrappers

**New file:** `pkg/k8serrors/errors.go`

```go
package k8serrors

import (
    "errors"
    "strings"

    "som-platform/pkg/apperrors"
)

// WrapK8sError wraps a Kubernetes API error with structured context.
// Returns nil if err is nil.
func WrapK8sError(err error, operation string, requestID string) *apperrors.AppError {
    if err == nil {
        return nil
    }

    // Detect error type for specific messaging
    errorType := "Unknown"
    msg := err.Error()

    switch {
    case strings.Contains(msg, "not found") || strings.Contains(msg, "NotFound"):
        errorType = "NotFound"
    case strings.Contains(msg, "connection refused"):
        errorType = "ConnectionRefused"
    case strings.Contains(msg, "timeout"):
        errorType = "Timeout"
    case strings.Contains(msg, "unauthorized") || strings.Contains(msg, "Forbidden"):
        errorType = "Unauthorized"
    }

    return apperrors.NewExternalError(operation, err).
        WithRequestID(requestID).
        WithDetail("service", "kubernetes").
        WithDetail("errorType", errorType)
}

// IsNotFound checks if K8s error is a "not found" error.
func IsNotFound(err error) bool {
    if err == nil {
        return false
    }
    return strings.Contains(err.Error(), "not found") ||
           strings.Contains(err.Error(), "NotFound")
}
```

**New file:** `pkg/exterrors/errors.go`

```go
package exterrors

import (
    "strings"

    "som-platform/pkg/apperrors"
)

// WrapRedisError wraps Redis errors with structured context.
func WrapRedisError(err error, operation string, requestID string) *apperrors.AppError {
    if err == nil {
        return nil
    }

    errorType := "Unknown"
    msg := err.Error()

    if strings.Contains(msg, "timeout") {
        errorType = "Timeout"
    } else if strings.Contains(msg, "connection refused") || strings.Contains(msg, "connect"):
        errorType = "Unavailable"
    } else if strings.Contains(msg, "i/o timeout") {
        errorType = "Timeout"
    }

    return apperrors.NewExternalError(operation, err).
        WithRequestID(requestID).
        WithDetail("service", "redis").
        WithDetail("errorType", errorType)
}

// WrapPrometheusError wraps Prometheus HTTP errors.
func WrapPrometheusError(err error, operation string, requestID string) *apperrors.AppError {
    if err == nil {
        return nil
    }

    return apperrors.NewExternalError(operation, err).
        WithRequestID(requestID).
        WithDetail("service", "prometheus")
}

// WrapSSHError wraps SSH execution errors.
func WrapSSHError(err error, operation string, host string, requestID string) *apperrors.AppError {
    if err == nil {
        return nil
    }

    errorType := "ExecutionError"
    msg := err.Error()

    if strings.Contains(msg, "connection refused") {
        errorType = "ConnectionRefused"
    } else if strings.Contains(msg, "i/o timeout") || strings.Contains(msg, "deadline exceeded") {
        errorType = "Timeout"
    } else if strings.Contains(msg, "unable to authenticate") {
        errorType = "AuthFailed"
    }

    return apperrors.NewExternalError(operation, err).
        WithRequestID(requestID).
        WithDetail("service", "ssh").
        WithDetail("host", host).
        WithDetail("errorType", errorType)
}
```

**Confidence:** MEDIUM — requires testing with actual K8s/Redis/Prometheus error responses to refine type detection.

---

### Layer 8: MODIFY — Services Layer

**Pattern change:** Service methods should use `apperrors.Wrap()` for repository errors and external client wrapper functions for K8s/Redis/Prometheus/SSH errors.

**Example change for `services/workload_service.go`:**

```go
// Before:
func (s *WorkloadService) ListPods(clusterID uint, namespace string, ...) (*PodListResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, fmt.Errorf("failed to get clientset: %w", err)
    }
    ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
    defer cancel()

    pods, err := client.CoreV1().Pods(ns).List(ctx, *opts)
    if err != nil {
        return nil, err  // Raw K8s error
    }
    ...
}

// After:
func (s *WorkloadService) ListPods(ctx context.Context, clusterID uint, namespace string, ...) (*PodListResponse, error) {
    requestID := ""
    if reqID, ok := ctx.Value("requestID").(string); ok {
        requestID = reqID
    }

    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, k8serrors.WrapK8sError(
            apperrors.Wrap(err, apperrors.LayerService, "GetClientset", "failed to get cluster client"),
            "ListPods", requestID)
    }
    ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
    defer cancel()

    pods, err := client.CoreV1().Pods(ns).List(ctx, *opts)
    if err != nil {
        return nil, k8serrors.WrapK8sError(err, "ListPods", requestID)
    }
    ...
}
```

**Key changes:**
1. Service methods that call external clients should accept `context.Context` and extract `requestID`
2. External client errors wrapped with `k8serrors.WrapK8sError`, `exterrors.WrapRedisError`, etc.
3. Repository errors wrapped with `apperrors.Wrap(err, LayerRepo, "FindByID", "...")`
4. **Circuit breaker integration** — external client calls should go through circuit breaker

**Circuit Breaker Integration:**

```go
// In services that call external clients
type ExternalCaller struct {
    breaker *breaker.Breaker
}

func (ec *ExternalCaller) Do(ctx context.Context, op string, fn func() error) error {
    result, err := ec.breaker.Execute(func() (interface{}, error) {
        return nil, fn()
    })
    if err != nil {
        if errors.Is(err, gobreaker.ErrOpenState) || errors.Is(err, gobreaker.ErrTooManyRequests) {
            return apperrors.NewExternalError(op, err).
                WithDetail("circuitBreaker", "open").
                WithDetail("suggestion", "try again later")
        }
        return err
    }
    return nil
}
```

**Confidence:** MEDIUM — service layer is the largest surface area, ~10 service files need modification.

---

### Layer 9: MODIFY — Repositories / Models Layer

**Pattern change:** Repository methods should wrap GORM errors with `apperrors.Wrap(err, LayerRepo, "FindByID", "...")`.

**Example change for model methods:**

```go
// In models/user.go or a separate repository package
func FindUserByID(db *gorm.DB, id uint) (*User, error) {
    var user User
    if err := db.Preload("Role").First(&user, id).Error; err != nil {
        if errors.Is(err, gorm.ErrRecordNotFound) {
            return nil, apperrors.NewNotFoundError("User", id)
        }
        return nil, apperrors.Wrap(err, apperrors.LayerRepo, "FindUserByID", "database query failed")
    }
    return &user, nil
}
```

**Impact:** Low — GORM errors are the main concern. Consider a shared `Repository` base struct.

**Confidence:** MEDIUM — repository pattern not fully established, may need to introduce it.

---

## Component Responsibilities (After Enhancement)

| Component | Responsibility | New/Modified |
|-----------|---------------|--------------|
| `pkg/apperrors` | Structured error type, Wrap/WithRequestID/WithDetail | **NEW** |
| `pkg/k8serrors` | K8s client-go error normalization | **NEW** |
| `pkg/exterrors` | Prometheus/SSH/Redis error normalization | **NEW** |
| `middleware/requestid.go` | Generate/propagate request UUID | **NEW** |
| `middleware/logging.go` | Structured HTTP request logging | **NEW** |
| `middleware/recovery.go` | Panic recovery with request ID | **MODIFIED** |
| `pkg/response` | Unified API response with request ID | **MODIFIED** |
| `pkg/breaker` | Circuit breaker (already exists, needs integration) | **MODIFIED** (integrate with external callers) |
| `pkg/logger` | Zap logger (caller skip enhancement) | **MODIFIED** |
| All controllers | Error handling with structured responses | **MODIFIED** |
| All services | Use apperrors.Wrap + external wrappers | **MODIFIED** |
| Repositories | Wrap GORM errors with apperrors | **MODIFIED** |

---

## Data Flow (After Enhancement)

### Request Flow with Error Tracking

```
HTTP Request
    │
    ├─ RequestID middleware: generates/extracts X-Request-ID
    │   └─ c.Set("requestID", id), c.Header("X-Request-ID", id)
    │
    ├─ Logging middleware: logs request start
    │   └─ requestID, method, path, clientIP
    │
    ├─ Recovery middleware: catches panics
    │   └─ logs panic with stack + requestID
    │
    ├─ JWT + AuditLog (unchanged)
    │
    ▼
Controller.method(ctx)
    │
    ├─ Parse params (unchanged)
    │
    ├─ Call svc.DoSomething(ctx, args)  // ctx carries requestID
    │   │
    │   ├─ Service: apperrors.Wrap(repo.Find(), LayerRepo, "Find", "")
    │   │   └─ Repository: GORM returns error
    │   │
    │   ├─ Service: k8serrors.Wrap(client.Pods().List(), "ListPods", reqID)
    │   │   └─ K8s Client: returns error
    │   │   └─ k8serrors.WrapK8sError: converts to AppError{LayerExternal}
    │   │
    │   └─ Return: *AppError or nil
    │
    ├─ Controller handles error:
    │   ├─ If *AppError:
    │   │   ├─ Log full error (layer + operation + cause + details)
    │   │   ├─ If LayerExternal: HTTP 502 + details
    │   │   └─ Else: HTTP 500 + generic message
    │   └─ Else: HTTP 500 + "internal error"
    │
    └─ response.Success/Error (includes requestId in body)
        │
        ▼
Logging middleware (response): logs completion
    └─ requestID, status, latency, userId
```

---

## Fault Isolation Strategy

### Problem
External client (K8s/Prometheus/SSH/Redis) timeouts or errors can propagate and crash unrelated API endpoints. A single cluster being down should not make the menu sidebar disappear.

### Solution

**1. Circuit Breaker around external calls (already exists `pkg/breaker`, needs integration)**

```go
// In ClusterRegistry or as a wrapper
type ClusterClientset struct {
    client  *kubernetes.Clientset
    breaker *breaker.Breaker
}

func (cc *ClusterClientset) ListPods(ctx context.Context, ns string, opts metav1.ListOptions) (*corev1.PodList, error) {
    var result *corev1.PodList
    _, err := cc.breaker.Execute(func() (interface{}, error) {
        var listErr error
        result, listErr = cc.client.CoreV1().Pods(ns).List(ctx, opts)
        return result, listErr
    })
    return result, err
}
```

**2. Graceful degradation for non-critical features**

```go
// Example: menu loading continues even if K8s clusters unreachable
func (s *MenuService) GetMenus(ctx context.Context, userID uint) ([]Menu, error) {
    menus, err := s.repo.FindMenusByUser(userID)
    if err != nil {
        return nil, err
    }

    // Try to enrich with K8s cluster status (non-blocking failure)
    go func() {
        ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
        defer cancel()
        status, err := s.clusterSvc.GetClusterStatus(ctx, userID)
        if err != nil {
            logger.L().Warn("failed to enrich menu with cluster status",
                zap.Error(err),
                zap.String("userId", strconv.FormatUint(uint64(userID), 10)),
            )
        }
        // Update cache or notify frontend via SSE
    }()

    return menus, nil
}
```

**3. Separate goroutine for non-critical operations (already exists in audit.go)**

The current `AuditLog` middleware already runs in a goroutine. Ensure it logs errors:

```go
go func() {
    if err := db.Create(&log).Error; err != nil {
        logger.L().Error("audit log write failed",
            zap.Error(err),
            zap.String("userId", strconv.FormatUint(uint64(uid), 10)),
        )
    }
}()
```

---

## Build Order (Dependency-Aware)

**Phase 1: Foundation (No breaking changes)**

1. **`pkg/apperrors`** — new error type, no dependencies
2. **`pkg/logger`** — caller skip enhancement, no dependencies
3. **`middleware/requestid`** — new middleware, no dependencies
4. **`middleware/logging`** — new middleware, depends on logger + requestid
5. **Update `routes/router.go`** — wire in requestid + logging middleware (no breaking changes to handlers yet)

**Phase 2: Response Layer (Breaking change)**

6. **`pkg/response`** — add requestId to Success/Error, **BREAKING** (all controllers must be updated)
7. **Update all controllers** — add requestId extraction and pass to services

**Phase 3: Service Layer (Gradual migration)**

8. **`pkg/k8serrors`** — new, depends on apperrors
9. **`pkg/exterrors`** — new, depends on apperrors
10. **`pkg/breaker` integration** — modify to work with external callers
11. **Update services** — start with most critical (WorkloadService, ExecutionService) then others

**Phase 4: Repository Layer (Lowest priority)**

12. **Update repositories/models** — wrap GORM errors with apperrors
13. **Update `middleware/recovery`** — use apperrors for panic logging

**Rationale:**
- Phase 1 is pure additive, no risk to existing functionality
- Phase 2 is breaking but localized to response format
- Phase 3-4 gradually migrate the core error flow
- By Phase 4, all layers support full-chain tracking

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Over-Wrapping

**Bad:**
```go
return nil, apperrors.Wrap(
    apperrors.Wrap(
        apperrors.Wrap(err, LayerService, "A", ""),
        LayerRepo, "B", ""),
    LayerExternal, "C", "")
```

**Problem:** Creates deeply nested error chains with no value.

**Do this instead:**
```go
if err != nil {
    return nil, k8serrors.WrapK8sError(err, "ListPods", requestID)
}
// Only wrap at external client boundary
```

### Anti-Pattern 2: Losing Original Error in Transition

**Bad:**
```go
if err != nil {
    return nil, errors.New("K8s call failed: " + err.Error())  // Loses error chain!
}
```

**Do this instead:**
```go
if err != nil {
    return nil, k8serrors.WrapK8sError(err, "ListPods", requestID)  // Preserves Unwrap()
}
```

### Anti-Pattern 3: Logging and Returning the Same Error

**Bad:**
```go
logger.L().Error("ListPods failed", zap.Error(err))
return nil, err  // Error logged AND returned to client
```

**Problem:** Double logging, sensitive internal errors leaked to client.

**Do this instead:**
```go
return nil, k8serrors.WrapK8sError(err, "ListPods", requestID)
// Let controller decide what to log and what to return
```

### Anti-Pattern 4: Panic on Expected Errors

**Bad:**
```go
if err != nil {
    panic(err)  // Never do this for expected errors!
}
```

**Problem:** Recovery middleware logs panic, but this is for *exceptional* cases only.

**Do this instead:**
```go
if err != nil {
    return nil, apperrors.Wrap(err, LayerService, "Find", "record not found")
}
```

---

## Scaling Considerations

| Scale | Error Tracking Impact |
|-------|----------------------|
| 50-200 users (current) | Full error tracking is fine, no scaling concerns |
| 200-1000 users | Ensure Zap logger buffer not blocking — use async logger |
| 1000+ users | Consider sampling errors (log 1% of non-5xx), centralized log aggregation (Loki/ELK) |

**First bottleneck:** Audit log async writes could backlog under high write load. Consider batching or dropping audit logs before critical path is affected.

**Second bottleneck:** Request ID propagation through context — ensure no goroutine leaks request ID (use `context.WithValue(ctx, "requestID", reqID)` not `c.Set`).

---

## Open Questions

1. **Context propagation in services:** Services currently don't accept `context.Context` in all methods. Migration path: add `ctx context.Context` to service methods that need request ID, keep existing signatures for read-only/repo-only methods.

2. **Error code mapping:** Should external errors (502) have distinct error codes in the API response body (e.g., `EXT_001`) for frontend handling? Currently uses HTTP status codes only.

3. **Audit log goroutine errors:** Currently errors from audit log DB writes are silently dropped. Is logging to stderr acceptable, or should there be a dead-letter queue?

4. **Error sampling:** At high scale, should we sample 5xx errors to reduce log volume? Not needed for current 50-200 user scale.

---

## Sources

- [Go errors package](https://pkg.go.dev/errors) — `errors.Is`, `errors.As`, `%w` wrapping
- [Zap structured logging](https://pkg.go.dev/go.uber.org/zap) — caller attribution, field types
- [Gin middleware pattern](https://gin-gonic.com/docs/examples/using-middleware/) — middleware chain ordering
- [Gobreaker](https://github.com/sony/gobreaker) — circuit breaker for fault isolation
- [Kubernetes client-go error handling](https://github.com/kubernetes/client-go/blob/master/kubernetes/typed/core/v1/pod.go) — error types
- [Standard library errors + fmt wrapping](https://go.dev/blog/go1.13-errors) — error wrapping best practices
