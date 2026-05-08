# Pitfalls Research: SOM-Platform v2.0 Error Handling

**Domain:** Go/Gin REST API Full-Chain Error Tracking + Structured Logging
**Researched:** 2026-05-08
**Confidence:** HIGH (codebase analysis + Go error handling best practices)

---

## Critical Pitfalls: Adding Error Handling to Existing Go Code

### Pitfall E1: Error Message Leaking to Clients

**What goes wrong:**
Internal error details (database errors, K8s API errors, file paths, stack traces) are exposed directly to API clients via `err.Error()`.

**Why it happens:**
```go
// CURRENT PATTERN in controllers/workload_controller.go:44
response.Error(ctx, http.StatusInternalServerError, "failed to get cluster overview: "+err.Error())
```

**Consequences:**
- Database connection strings, SQL syntax, table names leaked
- K8s API errors reveal internal cluster structure
- Stack traces can reveal server filesystem layout
- Security audit failures (PCI-DSS, SOC2)

**Prevention:**
```go
// NEVER expose raw error to client
response.Error(ctx, http.StatusInternalServerError, "failed to get cluster overview")

// INSTEAD: Log the detailed error server-side, return generic message to client
logger.L().Error("failed to get cluster overview",
    zap.Error(err),
    zap.Uint("cluster_id", clusterID),
    zap.String("request_id", c.GetString("requestId")),
)
response.Error(ctx, http.StatusInternalServerError, "failed to get cluster overview")
```

**Phase to address:** v2.0 Phase 1 - Error Response Unification

---

### Pitfall E2: Error Context Lost via fmt.Errorf Without %w

**What goes wrong:**
Errors are wrapped but lose chainability because `%v` or `%s` is used instead of `%w`.

**Why it happens:**
```go
// WRONG - loses error chain
return nil, fmt.Errorf("failed to list pods: %v", err)
return nil, fmt.Errorf("failed to list pods: %s", err.Error())

// CORRECT - preserves chain
return nil, fmt.Errorf("failed to list pods: %w", err)
```

**Consequences:**
- `errors.Is()` and `errors.As()` fail
- Cannot detect specific error types (e.g., `context.DeadlineExceeded`)
- Log messages say "failed to list pods" but don't show root cause

**Current state:**
- Only 4 `fmt.Errorf` calls in codebase
- Only 4 `errors.Is/As/Unwrap` calls in codebase
- 220+ `if err != nil` patterns indicate many unhandled chains

**Prevention:**
```go
// Always use %w for error wrapping
return nil, fmt.Errorf("service.workload.list_pods: %w", err)

// For sentinel errors, use errors.Join (Go 1.20+)
return nil, fmt.Errorf("service.workload.list_pods: %w", err)
```

**Phase to address:** v2.0 Phase 1 - Error Wrapping Infrastructure

---

### Pitfall E3: Error Swallowing with Blank Identifier

**What goes wrong:**
Errors are ignored using `_` or empty `if err != nil { return }` blocks.

**Why it happens:**
```go
// BLATANT SWALLOWING
_, _ = strconv.Atoi(ctx.DefaultQuery("limit", "20"))

// SUBTLE SWALLOWING
if err != nil {
    // log but don't return
    logger.L().Warn("context canceled", zap.Error(err))
    return
}
```

**Current state:**
Found 220+ `if err != nil` patterns. Without auditing each one, some likely swallow errors.

**Consequences:**
- Failures are silent
- Operations continue with invalid state
- Debugging becomes impossible

**Prevention:**
```go
// STRICT: Every error must be handled or explicitly documented
limit, err := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
if err != nil {
    // Either fail fast or document why it's safe to ignore
    // For pagination defaults, sanitize is acceptable:
    limit = 20
    logger.L().Debug("invalid limit, using default", zap.String("provided", ctx.Query("limit")))
}

// NEVER do this:
if err != nil { return }  // Silent swallow
```

**Phase to address:** v2.0 Phase 1 - Error Audit + Strict Linting

---

### Pitfall E4: Request ID Not Propagated Through Call Chain

**What goes wrong:**
When an error occurs, there's no correlation ID to trace it across service/DB/K8s/logs.

**Why it happens:**
- No middleware injects request ID into context
- Context doesn't carry request ID
- Logs from different services have no common identifier

**Current state:**
- `pkg/logger/logger.go` uses global logger with no request context
- Each log call manually adds fields, but no request ID field

**Consequences:**
- Debugging production issues requires grep-ing logs by timestamp
- Impossible to correlate frontend error with backend log entry
- Distributed tracing is impossible without correlation ID

**Prevention:**
```go
// Middleware must inject request ID
func RequestIdMiddleware() gin.HandlerFunc {
    return func(c *gin.Context) {
        requestID := c.GetHeader("X-Request-ID")
        if requestID == "" {
            requestID = generateUUID()
        }
        c.Set("requestId", requestID)
        c.Header("X-Request-ID", requestID)
        c.Next()
    }
}

// Context-aware logger extracts request ID
func WithRequestId(ctx context.Context) *zap.Logger {
    if rid, ok := ctx.Value("requestId").(string); ok {
        return L().With(zap.String("request_id", rid))
    }
    return L()
}
```

**Phase to address:** v2.0 Phase 2 - Request ID Middleware + Context Logger

---

### Pitfall E5: Structured Logging Field Inconsistency

**What goes wrong:**
Log fields are named differently across the codebase, making log aggregation and searching difficult.

**Why it happens:**
```go
// Inconsistent field names
logger.L().Error("failed", zap.Uint("clusterID", clusterID))
logger.L().Error("failed", zap.Uint("cluster_id", clusterID))
logger.L().Error("failed", zap.String("cluster", fmt.Sprintf("%d", clusterID)))
```

**Conventions required:**
| Entity | Field Name | Example |
|--------|------------|---------|
| Cluster ID | `cluster_id` | `zap.Uint("cluster_id", 5)` |
| Namespace | `namespace` | `zap.String("namespace", "default")` |
| Request ID | `request_id` | `zap.String("request_id", rid)` |
| Duration | `duration_ms` | `zap.Int64("duration_ms", elapsed.Milliseconds())` |
| Error | `error` | `zap.Error(err)` |

**Prevention:**
Create `pkg/logger/fields.go` with consistent field constructors:
```go
func ClusterID(id uint) zap.Field { return zap.Uint("cluster_id", id) }
func Namespace(ns string) zap.Field { return zap.String("namespace", ns) }
func RequestID(id string) zap.Field { return zap.String("request_id", id) }
func Duration(d time.Duration) zap.Field { return zap.Int64("duration_ms", d.Milliseconds()) }
```

**Phase to address:** v2.0 Phase 2 - Logger Field Conventions

---

### Pitfall E6: Logging Performance Overhead from Excessive Fields

**What goes wrong:**
Every log statement creates many Zap fields, causing CPU overhead in hot paths.

**Why it happens:**
```go
// BAD: Creating expensive fields in hot paths
for i, pod := range pods {
    logger.L().Debug("processing pod",
        zap.Int("index", i),
        zap.String("pod_name", pod.Name),
        zap.String("namespace", pod.Namespace),
        zap.String("phase", string(pod.Status.Phase)),
        // ... 10+ fields per iteration
    )
}
```

**Consequences:**
- 10-20% CPU overhead from logging in loops
- Memory pressure from Zap's field pool
- Log volume overwhelming log aggregation system

**Prevention:**
```go
// BETTER: Use structured contexts, reduce per-item fields
logger.L().Debug("processing pods",
    zap.Int("total", len(pods)),
    zap.String("namespace", namespace),
)
// Then per-item at DEBUG level only when needed:
if logger.L().Core().Enabled(zapcore.DebugLevel) {
    logger.L().Debug("pod detail", zap.String("pod", pod.Name), zap.String("phase", string(pod.Status.Phase)))
}
```

**Phase to address:** v2.0 Phase 2 - Log Performance Budget

---

### Pitfall E7: External Client Errors Not Wrapped = No Error Type Checking

**What goes wrong:**
K8s, Prometheus, SSH, Redis errors are returned as opaque types, making it impossible to implement fault isolation.

**Why it happens:**
```go
// prometheus.go:77-79 - raw error returned
resp, err := c.client.Get(urlStr)
if err != nil {
    return nil, err  // No wrapping!
}

// prometheus.go:84-85 - JSON decode error not wrapped
if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
    return nil, err  // No wrapping!
}
```

**Current state:**
- Prometheus client returns raw errors
- K8s client errors not wrapped
- SSH executor errors partially wrapped
- Redis errors not wrapped

**Consequences:**
- Cannot detect timeout vs connection refused vs not found
- Cannot implement retry logic
- Cannot distinguish retriable vs fatal errors

**Prevention:**
```go
// Wrap ALL external client errors
type ExternalError struct {
    Service   string // "prometheus", "kubernetes", "ssh"
    Operation string // "query", "list_pods", "dial"
    Err       error
}

func (e *ExternalError) Error() string {
    return fmt.Sprintf("external.%s.%s: %v", e.Service, e.Operation, e.Err)
}

func (e *ExternalError) Unwrap() error { return e.Err }

// Then use:
if err != nil {
    return nil, &ExternalError{Service: "prometheus", Operation: "query", Err: err}
}
```

**Phase to address:** v2.0 Phase 3 - External Client Error Wrapper

---

### Pitfall E8: Breaking Existing APIs When Adding Error Middleware

**What goes wrong:**
New error handling middleware changes response format, breaks existing API contracts.

**Why it happens:**
```go
// Adding requestId to response breaks existing clients:
// OLD: {code: 0, message: "success", data: {...}}
// NEW: {code: 0, message: "success", data: {...}, requestId: "abc"}
```

**Prevention:**
1. **Version the response structure** - `ResponseV1`, `ResponseV2`
2. **Feature flags** - Only add requestId for new endpoints
3. **Backward compatibility testing** - Verify existing clients still work
4. **Opt-in headers** - `Prefer: include-request-id`

**Phase to address:** v2.0 Phase 1 - API Compatibility Verification

---

### Pitfall E9: Panic in Recover Middleware Causes Inconsistent State

**What goes wrong:**
`recover()` catches panic but request context is left inconsistent (DB transaction open, file handle leaked).

**Current recovery.go pattern:**
```go
func Recovery() gin.HandlerFunc {
    return func(c *gin.Context) {
        defer func() {
            if err := recover(); err != nil {
                logger.L().Error("panic recovered", zap.Any("error", err), zap.Stack("stack"))
                response.Error(c, 500, "internal server error")
                c.Abort()
            }
        }()
        c.Next()
    }
}
```

**Consequences:**
- Open DB transactions not rolled back
- K8s client connections not closed
- Goroutines spawned by request may leak

**Prevention:**
```go
// Add cleanup registry to context
type cleanup struct {
    fns []func()
}
ctx := context.WithValue(c.Request.Context(), cleanupKey{}, &cleanup{})

// Register cleanup in handlers that open resources
ctx.Value(cleanupKey{}).(*cleanup).Add(func() {
    tx.Rollback()
    client.Close()
})

// In recover middleware:
defer func() {
    if err := recover(); err != nil {
        // Run all registered cleanups
        if cl, ok := ctx.Value(cleanupKey{}).(*cleanup); ok {
            for _, fn := range cl.fns {
                fn()
            }
        }
    }
}()
```

**Phase to address:** v2.0 Phase 3 - Panic Recovery Enhancement

---

### Pitfall E10: Timeout Deadlines Not Propagated to External Clients

**What goes wrong:**
Request has 30s timeout but K8s/Prometheus calls have no timeout, causing request to hang.

**Why it happens:**
```go
// In workload_service.go:37-38
ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
defer cancel()
// BUT the client.Discovery().ServerVersion() call uses parent context
// NOT the derived timeout context!
```

**Consequences:**
- K8s API slow response causes Gin handler to timeout
- Client waits 30s for "Internal Server Error" instead of fast fail
- Connection pool exhaustion

**Prevention:**
```go
// CRITICAL: Pass timeout context to ALL external calls
nodes, err := client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})  // ctx, not context.Background()
```

**Current issues found:**
- `services/workload_service.go` uses `context.Background()` for some calls
- Prometheus client has hardcoded 10s timeout but no context propagation
- SSH executor has default timeout but not per-request

**Phase to address:** v2.0 Phase 2 - Context Propagation Audit

---

### Pitfall E11: Graceful Degradation Not Implemented for External Services

**What goes wrong:**
Single K8s cluster down causes entire platform menu to be inaccessible.

**Why it happens:**
- No circuit breaker
- Frontend tries to load all clusters in parallel
- One 500 error rejects entire render

**Prevention:**
```go
// Implement circuit breaker per external service
type CircuitBreaker struct {
    failures    int
    lastFailure time.Time
    threshold   int
    cooldown    time.Duration
}

func (cb *CircuitBreaker) Allow() bool {
    if cb.failures >= cb.threshold {
        if time.Since(cb.lastFailure) > cb.cooldown {
            cb.failures = 0
            return true
        }
        return false
    }
    return true
}

// Return degraded response, not error
type ClusterListResponse struct {
    Clusters []ClusterInfo `json:"clusters"`
    Degraded []uint        `json:"degraded,omitempty"` // IDs of unavailable clusters
}
```

**Phase to address:** v2.0 Phase 4 - Circuit Breaker + Degraded Responses

---

## Moderate Pitfalls

### Pitfall E12: Log Level Not Adaptive

**What goes wrong:**
Production runs at Info level, missing Debug details needed for debugging.

**Prevention:**
- Allow runtime log level changes via signal/SIGHUP
- Include version/build info in startup logs
- Use structured `SugaredLogger` for complex object serialization

---

### Pitfall E13: Error Response Format Not Versioned

**What goes wrong:**
Adding `requestId` field to error response breaks existing frontend parsing.

**Prevention:**
- Document response format per API version
- Use content negotiation: `Accept: application/vnd.som.v1+json`
- Maintain backward compatibility

---

### Pitfall E14: Frontend Error Boundary Not Integrated with Backend Errors

**What goes wrong:**
Frontend shows generic "Network Error" when backend returns structured error.

**Prevention:**
- Backend error response: `{code, message, requestId, details?}`
- Frontend ErrorBoundary reads `code` for error type
- Show `requestId` to user for support correlation

---

## Integration Gotchas: External Clients

| Client | Common Mistake | Correct Approach |
|--------|---------------|------------------|
| **K8s client-go** | Not passing timeout context | Always create derived context with timeout |
| **Prometheus** | Ignoring response Status field | Check `result.Status == "success"` |
| **Redis** | No connection pool limits | Set `PoolSize`, `PoolTimeout` |
| **SSH** | No connection timeout | Set `Timeout` on `ssh.ClientConfig` |
| **MySQL/GORM** | Transactions left open | Always `defer tx.Rollback()` unless committed |

---

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| **Logging in hot loops** | 10-20% CPU overhead | Use `Enabled()` check before expensive field creation | 1000+ pods in list loop |
| **String formatting in logs** | Memory allocation spikes | Use Zap's native field types, avoid `fmt.Sprintf` | Debug logging enabled |
| **Global logger contention** | Lock contention at high concurrency | Use `zap.NewNop()` in tests, pool loggers | 50+ concurrent requests |
| **JSON encoding errors** | Slow path in Zap | `encoderConfig` optimization | High error rate |

---

## "Looks Done But Isn't" Checklist

### Error Wrapping
- [ ] **Sentinel errors defined** - `var ErrNotFound = errors.New("not found")` for each domain
- [ ] **Every external call wrapped** - K8s, Prometheus, Redis, SSH all return `*ExternalError`
- [ ] **%w used everywhere** - No `%v` or string concatenation in error wrapping
- [ ] **errors.Is tested** - All sentinel errors checked with `errors.Is()`
- [ ] **errors.As tested** - Custom error types checked with `errors.As()`

### Logging
- [ ] **Request ID in every log entry** - grep for `request_id` field in logs
- [ ] **Duration logged for external calls** - `duration_ms` field present
- [ ] **Error chain logged** - `zap.Error(err)` preserves full chain
- [ ] **No sensitive data in logs** - Passwords, tokens not logged
- [ ] **Structured fields used** - No `fmt.Sprintf` for log messages

### API Responses
- [ ] **Generic messages to clients** - No `err.Error()` in client-facing messages
- [ ] **Request ID in error response** - `requestId` field present
- [ ] **HTTP status codes correct** - 400 for validation, 404 for not found, 500 for internal
- [ ] **Response format versioned** - `ResponseV1` vs `ResponseV2` if format changes

### Fault Isolation
- [ ] **Timeout on every external call** - No `context.Background()` in request path
- [ ] **Circuit breaker configured** - Per-service failure threshold
- [ ] **Graceful degradation** - Partial data returned when possible
- [ ] **Panic recovery cleans up** - Open resources released

---

## Recovery Strategies

| Pitfall | Detection | Recovery Cost | Recovery Steps |
|---------|-----------|---------------|---------------|
| E1: Error leaking | Security scan / code review | MEDIUM | Replace all `err.Error()` in response with generic messages |
| E2: Lost context | `errors.Is()` returns false | HIGH | Audit all `fmt.Errorf` calls, add `%w` |
| E3: Swallowed errors | Silent failures in logs | HIGH | Add `golangci-lint` errcheck, fix each occurrence |
| E6: Logging overhead | CPU profiling | MEDIUM | Run `pprof` with debug logging, optimize hot paths |
| E7: No error wrapping | Circuit breaker never trips | HIGH | Add wrapper types, audit all external calls |
| E10: Timeout not propagated | Requests hang | MEDIUM | Audit `context.Background()` usage in request paths |

---

## Pitfall-to-Phase Mapping

| Pitfall | Phase | Verification |
|---------|-------|--------------|
| E1: Error message leaking | Phase 1 | API returns generic messages; raw errors only in logs |
| E2: Error context lost | Phase 1 | `errors.Is()` works for all sentinel errors |
| E3: Error swallowing | Phase 1 | `golangci-lint errcheck` passes |
| E4: Request ID tracking | Phase 2 | All log entries have `request_id` |
| E5: Field inconsistency | Phase 2 | Field naming convention doc followed |
| E6: Logging overhead | Phase 2 | CPU profiling shows <5% logging overhead |
| E7: External client errors | Phase 3 | All external errors wrapped in `*ExternalError` |
| E8: API compatibility | Phase 1 | Existing API tests still pass |
| E9: Panic recovery | Phase 3 | Resources cleaned up on panic |
| E10: Timeout propagation | Phase 2 | No `context.Background()` in request paths |
| E11: Graceful degradation | Phase 4 | One cluster down = partial data, not 500 |

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| **Phase 1: Error Infrastructure** | E8: Breaking APIs | Version response structures, add compatibility tests |
| **Phase 1: Error Wrapping** | E2: Using %v instead of %w | Linting rule `errorlint` |
| **Phase 2: Context/Logger** | E10: Background context | Audit every context.Background() |
| **Phase 3: External Clients** | E7: Not wrapping errors | Every external call must return wrapped error |
| **Phase 4: Fault Isolation** | E11: One failure = total failure | Circuit breaker + degraded response |

---

## Sources

**Confidence: HIGH** — Findings based on:
- Codebase analysis of 220+ `if err != nil` patterns
- Only 4 `fmt.Errorf %w` calls vs 220 error handling sites
- Only 4 `errors.Is/As/Unwrap` calls
- Error message leaking via `err.Error()` in 30+ controller locations
- K8s client-go error handling patterns (official documentation)
- Go error handling best practices (Go blog, Uber Zap documentation)

**Key files analyzed:**
- `controllers/workload_controller.go` - Error leaking via `err.Error()`
- `controllers/menu_controller.go` - Raw `err.Error()` in responses
- `services/workload_service.go` - 28 error wrapping patterns (some correct, some not)
- `pkg/monitoring/prometheus.go` - Raw errors returned without wrapping
- `middleware/recovery.go` - Panic recovery without cleanup
- `pkg/logger/logger.go` - Global logger without request context

---

*Pitfalls research for: v2.0 Full-Chain Error Tracking + Structured Logging*
*Researched: 2026-05-08*
