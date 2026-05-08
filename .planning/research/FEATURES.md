# Feature Landscape: Full-Chain Error Tracking & Structured Logging

**Domain:** Go/Gin REST API error handling and structured logging
**Researched:** 2026-05-08
**Confidence:** HIGH (based on Go standard library patterns, Zap ecosystem, and existing codebase analysis)

## Executive Summary

Full-chain error tracking in Go REST APIs enables errors to carry contextual information as they propagate through layers (handler -> service -> repository/external client). Structured logging ensures each log entry contains rich, queryable fields rather than plain text. For SOM-Platform, this means every API request gets a unique request ID that flows through all log entries, external client errors (K8s, Prometheus, Jenkins, SSH, MySQL, Redis) are normalized into consistent error types, and log entries include layer, function name, file:line, operation description, duration, and request ID.

## Table Stakes Features

Features users expect in any production REST API. Missing these = product feels broken or unmaintainable.

### 1. Request ID Propagation

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Unique request ID per HTTP request | Correlate all logs for a single request | LOW | UUID v4 or similar, stored in context |
| Request ID in HTTP response headers | Client can include in support tickets | LOW | `X-Request-ID` header |
| Request ID in all log entries | Full trace from single request | LOW | Must flow through context.Context |
| Request ID in error responses | Users report with ID for debugging | LOW | Include in `{code, message, data, requestId}` |

**Current state:** No request ID implementation exists.

**Implementation pattern:**
```go
// Middleware generates request ID
func RequestIDMiddleware() gin.HandlerFunc {
    return func(c *gin.Context) {
        requestID := c.GetHeader("X-Request-ID")
        if requestID == "" {
            requestID = uuid.New().String()
        }
        c.Set("requestID", requestID)
        c.Header("X-Request-ID", requestID)
        c.Next()
    }
}

// In any function, extract from context
func GetRequestID(ctx context.Context) string {
    if id, ok := ctx.Value("requestID").(string); ok {
        return id
    }
    return ""
}

// In logger calls
logger.L().Info("listing deployments",
    zap.String("request_id", GetRequestID(ctx)),
    zap.String("namespace", ns),
)
```

### 2. Structured Error Types with Codes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Domain-specific error types | Distinguish K8s errors from DB errors programmatically | MEDIUM | e.g., `ErrK8sAPI`, `ErrDatabase`, `ErrAuthentication` |
| Error codes (machine-readable) | API responses need stable error codes | LOW | E.g., `K8S_RESOURCE_NOT_FOUND`, `AUTH_INVALID_TOKEN` |
| Error wrapping with context | Chain errors without losing original error | LOW | Use `fmt.Errorf("context: %w", err)` |
| Errors.Is / Errors.As support | Check error types in handlers | LOW | Requires custom error types with Unwrap() |

**Current state:** All errors are plain `errors.New()` strings, no codes, no types.

**Implementation pattern:**
```go
// Error codes (string constants for stability)
const (
    ErrCodeK8sNotFound     = "K8S_RESOURCE_NOT_FOUND"
    ErrCodeK8sTimeout      = "K8S_API_TIMEOUT"
    ErrCodeK8sUnauthorized = "K8S_UNAUTHORIZED"
    ErrCodeDBNotFound       = "DB_RECORD_NOT_FOUND"
    ErrCodeDBSaveFailed     = "DB_SAVE_FAILED"
    ErrCodeAuthInvalid     = "AUTH_INVALID_CREDENTIALS"
    ErrCodeAuthExpired      = "AUTH_TOKEN_EXPIRED"
)

// Domain errors with code, message, and underlying error
type DomainError struct {
    Code    string // Machine-readable code
    Message string // Human-readable message
    Cause   error  // Wrapped underlying error
    Layer   string // "handler" | "service" | "repository" | "external"
}

func (e *DomainError) Error() string {
    if e.Cause != nil {
        return fmt.Sprintf("%s: %s: %v", e.Layer, e.Message, e.Cause)
    }
    return fmt.Sprintf("%s: %s", e.Layer, e.Message)
}

func (e *DomainError) Unwrap() error {
    return e.Cause
}

// Constructor helpers
func NewK8sError(layer, message string, cause error) *DomainError {
    return &DomainError{
        Code:    "K8S_" + strings.ToUpper(strings.ReplaceAll(message, " ", "_")),
        Message: message,
        Cause:   cause,
        Layer:   layer,
    }
}

func NewDBError(layer, message string, cause error) *DomainError {
    return &DomainError{
        Code:    "DB_" + strings.ToUpper(strings.ReplaceAll(message, " ", "_")),
        Message: message,
        Cause:   cause,
        Layer:   layer,
    }
}

// Usage in service layer
func (s *WorkloadService) ListDeployments(ctx context.Context, clusterID uint, ns string) ([]DeploymentResponse, error) {
    client, err := s.clusterRegistry.GetClient(clusterID)
    if err != nil {
        return nil, NewK8sError("service", "failed to get cluster client", err)
    }

    deploys, err := client.AppsV1().Deployments(ns).List(ctx, metav1.ListOptions{})
    if err != nil {
        return nil, NewK8sError("service", "failed to list deployments", err)
    }
    // ...
}
```

### 3. Unified API Error Response Format

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| Consistent JSON structure | Frontend parsing expects consistent format | LOW | `{code, message, data, requestId}` |
| Error code (not HTTP status) | Machine-readable error identification | LOW | Same format as success response |
| Request ID included | Debugging with support | LOW | Add to all responses |
| No stack traces in production | Security + cleanliness | LOW | Only in debug mode |

**Current state:** Mixed formats - `c.JSON(400, gin.H{"error": "message"})` varies by endpoint.

**Implementation pattern:**
```go
// pkg/response/response.go
type Response struct {
    Code    string      `json:"code"`    // "0" for success, error code string otherwise
    Message string      `json:"message"` // Human-readable message
    Data    interface{} `json:"data"`
    RequestID string    `json:"requestId"`
}

// Error responses
func Error(c *gin.Context, httpCode int, err error) {
    requestID, _ := c.Get("requestID")

    var domainErr *DomainError
    if errors.As(err, &domainErr) {
        c.JSON(httpCode, Response{
            Code:    domainErr.Code,
            Message: domainErr.Message,
            Data:    nil,
            RequestID: requestID.(string),
        })
    } else {
        c.JSON(httpCode, Response{
            Code:    "INTERNAL_ERROR",
            Message: err.Error(),
            Data:    nil,
            RequestID: requestID.(string),
        })
    }
}

// HTTP status mapping (or explicit in call)
func ErrorWithStatus(c *gin.Context, httpCode int, err error) {
    // Same as above but httpCode determines response status
    Error(c, httpCode, err)
}
```

### 4. Structured Logging with Zap

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| JSON log format | Log aggregation systems parse JSON | LOW | Zap ProductionConfig already does this |
| Request ID in every log entry | Full request trace | LOW | Add via contextual logger |
| Layer/function context | Know which component logged | MEDIUM | Custom encode.Caller hex for caller file:line |
| Duration tracking | Identify slow operations | LOW | `time.Since(start)` pattern |
| Operation description | Human-readable log entries | LOW | Log with operation name |

**Current state:** Basic Zap logger with no structured fields, no request ID context.

**Implementation pattern:**
```go
// Contextual logger with request ID attached
func WithRequestID(ctx context.Context, logger *zap.Logger) *zap.Logger {
    requestID := GetRequestID(ctx)
    if requestID == "" {
        return logger
    }
    return logger.With(zap.String("request_id", requestID))
}

// Service layer logging
func (s *WorkloadService) ListDeployments(ctx context.Context, clusterID uint, ns string) ([]DeploymentResponse, error) {
    logger := WithRequestID(ctx, s.logger)
    start := time.Now()

    logger.Info("listing deployments",
        zap.String("namespace", ns),
        zap.Uint("cluster_id", clusterID),
    )

    client, err := s.clusterRegistry.GetClient(clusterID)
    if err != nil {
        logger.Error("failed to get cluster client",
            zap.Error(err),
            zap.Uint("cluster_id", clusterID),
            zap.Duration("duration", time.Since(start)),
        )
        return nil, NewK8sError("service", "failed to get cluster client", err)
    }

    deploys, err := client.AppsV1().Deployments(ns).List(ctx, metav1.ListOptions{})
    if err != nil {
        logger.Error("failed to list deployments",
            zap.Error(err),
            zap.String("namespace", ns),
            zap.Duration("duration", time.Since(start)),
        )
        return nil, NewK8sError("service", "failed to list deployments", err)
    }

    logger.Info("listed deployments",
        zap.Int("count", len(deploys.Items)),
        zap.Duration("duration", time.Since(start)),
    )
    // ...
}
```

---

## Differentiators

Features that set the product apart. Not required, but valuable for an ops platform.

### 5. External Client Error Normalization

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Unified K8s error handler | Consistent error codes for all K8s failures | MEDIUM | Map K8s API errors to DomainError |
| Prometheus error wrapper | Distinguish query timeout from API errors | MEDIUM | Important for monitoring integration |
| SSH executor error mapping | "Connection refused" vs "Auth failed" clearly identified | MEDIUM | SSH errors are cryptic by default |
| DB error categorization | Distinguish not-found from constraint violation | LOW | GORM has error types |
| Redis error handling | Cache miss vs connection failure | LOW | Different handling strategies |

**Value:** When Jenkins, K8s, and Prometheus all return errors in different formats, debugging which system failed requires deep knowledge. Normalized errors with consistent codes let operators (and frontend) respond appropriately.

**Implementation pattern:**
```go
// pkg/errors/k8s.go
func NormalizeK8sError(err error) *DomainError {
    if err == nil {
        return nil
    }

    // Use errors.Is for wrapped errors
    if errors.Is(err, context.DeadlineExceeded) {
        return NewK8sError("external", "K8s API timeout", err)
    }
    if errors.Is(err, context.Canceled) {
        return NewK8sError("external", "K8s API request cancelled", err)
    }

    // K8s API errors via client-go
    var apierr *k8s_api.APIStatus
    if errors.As(err, &apierr) {
        status := apierr.Status()
        switch status.Reason {
        case metav1.StatusReasonNotFound:
            return NewK8sError("external", "K8s resource not found", err)
        case metav1.StatusReasonUnauthorized:
            return NewK8sError("external", "K8s unauthorized", err)
        case metav1.StatusReasonForbidden:
            return NewK8sError("external", "K8s access forbidden", err)
        default:
            return NewK8sError("external", fmt.Sprintf("K8s API error: %s", status.Reason), err)
        }
    }

    // Fallback
    return NewK8sError("external", "K8s API error", err)
}

// pkg/errors/ssh.go
func NormalizeSSHError(err error) *DomainError {
    if err == nil {
        return nil
    }

    var opErr *net.OpError
    if errors.As(err, &opErr) {
        switch opErr.Err.Error() {
        case "connection refused":
            return &DomainError{Code: "SSH_CONNECTION_REFUSED", Message: "SSH connection refused", Cause: err, Layer: "external"}
        case "connection reset":
            return &DomainError{Code: "SSH_CONNECTION_RESET", Message: "SSH connection reset", Cause: err, Layer: "external"}
        }
    }

    return &DomainError{Code: "SSH_ERROR", Message: "SSH error", Cause: err, Layer: "external"}
}
```

### 6. Error Recovery with Graceful Degradation

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Panic recovery middleware | One bad handler doesn't crash server | LOW | gin.Recovery() with custom logger |
| External client timeout isolation | K8s slow response doesn't block all APIs | MEDIUM | Per-request context timeouts |
| Partial response support | Return partial data with error | MEDIUM | E.g., "2 of 5 namespaces loaded" |
| Circuit breaker pattern | Prevent cascade failures | HIGH | overkill for 50-200 users |

**Value:** In an ops platform, one failing cluster shouldn't make the whole dashboard unreachable. Graceful degradation shows what's available and clearly indicates what's degraded.

### 7. Log Level Classification

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| DEBUG: Detailed flow logging | Developers debug production issues | MEDIUM | Tradeoff: log volume |
| INFO: Request lifecycle | Operational visibility | LOW | Request start/end, key operations |
| WARN: Recoverable issues | "Something was wrong but we handled it" | LOW | Slow queries, retries, fallbacks |
| ERROR: Action required | Immediate attention needed | LOW | Failures that affect users |

**Value:** Operators need to filter logs by severity. DEBUG in production is typically too noisy but invaluable when investigating specific issues.

---

## Anti-Features

Features that seem good but create problems.

### Anti-Feature 1: Global Error Stack Traces in Production

| Why Requested | Why Problematic | Alternative |
|---------------|-----------------|-------------|
| Full stack trace helps debugging | Exposes internal paths, security risk | Only in debug mode or via explicit log field |
| Don't want to lose information | Too much noise in logs | Structured fields capture what matters |

**Better approach:** Log stack trace only when explicitly needed, store in separate log field, not in user-facing error message.

### Anti-Feature 2: Panic on Any External Client Error

| Why Requested | Why Problematic | Alternative |
|---------------|-----------------|-------------|
| Don't want to silently fail | Easy to detect issues | Return error, let caller decide |
| Missed error is serious | Better to fail fast | Proper error propagation with context |

**Better approach:** External client errors are expected (network issues happen). Return structured errors, log appropriately, don't crash.

### Anti-Feature 3: Logging Every Function Entry/Exit

| Why Requested | Why Problematic | Alternative |
|---------------|-----------------|-------------|
| Complete trace of execution | Massive log volume, performance impact | Log only at operation boundaries |
| Easy to see call flow | Noise obscures real issues | Use request ID to correlate |

**Better approach:** Log at service layer operation boundaries (e.g., "ListDeployments START/END") not at every function call.

### Anti-Feature 4: Custom Error Wrapping Library

| Why Requested | Why Problematic | Alternative |
|---------------|-----------------|-------------|
| More powerful than standard errors | Go 1.20+ errors package is sufficient | Use standard library errors |
| Different behavior across codebase | Inconsistency | Standard errors.Is, errors.As |

**Better approach:** Use Go 1.20+ standard library `errors.Join`, `errors.Is`, `errors.As` with custom DomainError type that implements Unwrap.

---

## Feature Dependencies

```
Request ID Propagation (Feature 1)
    ├── requires: Gin middleware at top of chain
    └── enhances: All logging features (2, 4, 5)

Domain Error Types (Feature 2)
    ├── requires: Nothing (standalone)
    └── enhances: Error Response (Feature 3), Error Normalization (Feature 5)

Unified Error Response (Feature 3)
    ├── requires: Request ID (Feature 1), Error Types (Feature 2)
    └── enhances: Frontend error handling

Structured Logging (Feature 4)
    ├── requires: Request ID (Feature 1)
    └── conflicts: Verbose DEBUG logging (Anti-Feature 3)

External Client Normalization (Feature 5)
    ├── requires: Domain Error Types (Feature 2)
    └── enhances: All service layer code

Panic Recovery (Feature 6)
    └── independent (but should be early in chain)

Log Level Classification (Feature 7)
    └── independent
```

### Dependency Notes

- **Request ID must come first** — All other features depend on having a request ID to include in their data
- **Domain Error Types enable everything else** — External normalization and unified responses both need this
- **Structured Logging builds on Request ID** — Can't log request context without ID propagation first
- **Unified Error Response needs both ID and Error Types** — All three features combine in the response

---

## MVP Definition

### Launch With (v2.0)

Minimum viable error tracking and structured logging.

- [ ] **Request ID Middleware** — Generate UUID per request, store in context, return in `X-Request-ID` header
- [ ] **DomainError type with codes** — Custom error type with `Code`, `Message`, `Cause`, `Layer` fields and `Unwrap()`
- [ ] **Error helpers per domain** — `NewK8sError()`, `NewDBError()`, `NewAuthError()` constructors
- [ ] **Unified Error Response** — `Response` struct with `{code, message, data, requestId}` returned by `response.Error()`
- [ ] **Structured logger with request ID** — Contextual logger that attaches request ID to all log entries
- [ ] **K8s error normalization** — Map client-go errors to DomainError with meaningful codes
- [ ] **Panic recovery middleware** — `gin.Recovery()` with structured logging (not default)

### Add After Validation (v2.x)

Once core is working, add these incrementally.

- [ ] **Prometheus error normalization** — Map query API errors
- [ ] **SSH executor error normalization** — Map connection and auth errors
- [ ] **DB error normalization via GORM** — Use GORM's built-in error types
- [ ] **Duration tracking in service layer** — `time.Since()` logged on all operations
- [ ] **WARN level for retries/fallbacks** — Classify recoverable issues

### Future Consideration (v3+)

Features to defer until product-market fit is established.

- [ ] **Circuit breaker** — Prevent cascade failures (overkill for 50-200 users)
- [ ] **Error tracking integration** — Sentry or similar for aggregation
- [ ] **Structured log sampling** — DEBUG logging at high volume
- [ ] **Frontend ErrorBoundary** — React error boundaries per major section

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Request ID Propagation | HIGH | LOW | P1 |
| DomainError type with codes | HIGH | LOW | P1 |
| Unified Error Response | HIGH | LOW | P1 |
| Structured logger with request ID | HIGH | MEDIUM | P1 |
| K8s error normalization | HIGH | MEDIUM | P1 |
| Panic recovery middleware | HIGH | LOW | P1 |
| Prometheus error normalization | MEDIUM | MEDIUM | P2 |
| SSH executor error normalization | MEDIUM | MEDIUM | P2 |
| DB error normalization | MEDIUM | LOW | P2 |
| Duration tracking | MEDIUM | LOW | P2 |
| Log level classification | MEDIUM | LOW | P3 |
| Circuit breaker | LOW | HIGH | P3 |
| Frontend ErrorBoundary | LOW | MEDIUM | P3 |

**Priority key:**
- P1: Must have for v2.0 launch
- P2: Should have, add in v2.x
- P3: Nice to have, future consideration

---

## Competitor Feature Analysis

| Feature | Datadog/Grafana Approach | Custom Implementation | Our Approach |
|---------|-------------------------|---------------------|--------------|
| Request ID | Auto-injected via agent | Must implement manually | Implement in middleware |
| Error codes | Unified error catalog | Must define ourselves | Define domain-specific codes |
| Log correlation | UI auto-correlates via request ID | Must include ID in all logs | Contextual logger |
| Error normalization | Via integrations | Must write adapters | Write normalization for each client |
| Stack traces | Automatic with source context | Only when DEBUG enabled | Only when explicitly needed |

---

## Sources

**Confidence: HIGH** — Based on:
- Go 1.20+ standard library `errors` package documentation
- Zap documentation (contextual logging, field types)
- OpenTelemetry Go error handling patterns (context7)
- Existing codebase patterns (Gin middleware, GORM error handling)
- Go idioms for error wrapping (errors.Is, errors.As, fmt.Errorf %w)

**Key patterns referenced:**
- `pkg/logger/logger.go` — Current basic Zap setup
- `pkg/response/response.go` — Current response format
- `middleware/jwt.go` — Existing Gin middleware pattern
- `services/workload_service.go` — Where K8s client errors originate
- `services/auth_service.go` — Where auth errors originate

---

## Open Questions

1. **Error code namespace:** Should codes be prefixed by service (K8S_*, DB_*, AUTH_*) or flat (RESOURCE_NOT_FOUND)?
2. **Log volume strategy:** For DEBUG logging, should we sample or rate-limit?
3. **Frontend error tracking:** Should React ErrorBoundary send errors to backend for aggregation?

*Feature research for: v2.0 Full-Chain Error Tracking & Structured Logging*
*Researched: 2026-05-08*
