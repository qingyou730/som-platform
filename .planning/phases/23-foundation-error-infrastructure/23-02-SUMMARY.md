---
phase: "23"
plan: "02"
type: "execute"
subsystem: "logger + middleware"
tags: ["logging", "middleware", "request-id", "caller-info"]
dependency_graph:
  requires: ["23-01"]
  provides: ["logger.ContextLogger", "errors.RequestIDMiddleware"]
  affects: ["routes", "services", "controllers"]
tech_stack:
  added: ["ContextLogger type", "RequestIDMiddleware"]
  patterns: ["caller-aware logging", "request ID propagation", "context injection"]
key_files:
  modified:
    - path: "pkg/logger/logger.go"
      description: "Enhanced with AddCallerSkip(2) + ContextLogger type with request ID injection"
    - path: "routes/router.go"
      description: "Registered errors.PanicRecoveryHandler + errors.RequestIDMiddleware after gin.New()"
  created:
    - path: "pkg/errors/request_id.go"
      description: "RequestIDMiddleware that generates/propagates X-Request-ID header"
decisions:
  - "Use local requestIDKey type in logger to avoid circular dependency with pkg/errors"
  - "ContextLogger.WithRequestID extracts request ID from context using local key type"
metrics:
  duration: "~5 minutes"
  completed: "2026-05-08T10:09:00Z"
  tasks_completed: 3
  files_created: 1
  files_modified: 2
---

# Phase 23 Plan 02 Summary: Logger Enhancement + Middleware Registration

## One-liner

增强 Zap logger 支持 caller 信息，创建 Request ID middleware 并注册到 Gin middleware chain。

## Completed Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Enhance Zap logger with caller skip | 4f729e4 | pkg/logger/logger.go |
| 2 | Create Request ID middleware | 64cb6d1 | pkg/errors/request_id.go |
| 3 | Register middleware in router | ae17baf | routes/router.go |

## Task Details

### Task 1: Enhance Zap logger with caller skip
- **Commit:** 4f729e4
- **Files:** pkg/logger/logger.go (66 lines)
- **Details:**
  - Added `zap.AddCaller()` and `zap.AddCallerSkip(2)` to Zap config for file:line caller info
  - Added `requestIDKey` type (local to avoid circular import with pkg/errors)
  - Added `ContextLogger` struct with logger, requestID, callerSkip fields
  - Added `WithRequestID(ctx context.Context)` function that extracts request ID from context
  - Added `Info`, `Error`, `Warn`, `Debug` methods that inject `request_id` field when present
  - Maintained backward compatibility via existing `L() *zap.Logger` function

**Note:** Used a local `requestIDKey` type instead of importing `pkg/errors.RequestIDKey` to avoid circular dependency. The `pkg/errors/recovery.go` imports `pkg/logger`, so logger cannot import `pkg/errors`.

### Task 2: Create Request ID middleware
- **Commit:** 64cb6d1
- **Files:** pkg/errors/request_id.go (42 lines)
- **Details:**
  - Added `RequestIDMiddleware()` returning `gin.HandlerFunc`
  - Checks incoming `X-Request-ID` header for upstream tracing
  - Generates UUID if no header provided
  - Stores request ID in Gin context via `c.Set("request_id", requestID)`
  - Adds `X-Request-ID` to response header
  - Creates new context with `context.WithValue(ctx, RequestIDKey{}, requestID)` for propagation
  - Calls `c.Next()` to continue request processing

### Task 3: Register middleware in router
- **Commit:** ae17baf
- **Files:** routes/router.go (+5 lines)
- **Details:**
  - Added `pkg/errors` import to routes/router.go
  - Registered `errors.PanicRecoveryHandler()` immediately after `gin.New()`
  - Registered `errors.RequestIDMiddleware()` after PanicRecoveryHandler
  - Error infrastructure middleware runs first for full request coverage, before Recovery/Cors/AuditLog

## Build Verification

- `go build ./pkg/logger/...` - PASSED
- `go build ./pkg/errors/...` - PASSED
- `go build ./routes/...` - PASSED
- `go build ./...` - PASSED

## Success Criteria

- [x] pkg/logger/logger.go has AddCallerSkip(2) and ContextLogger type
- [x] pkg/errors/request_id.go exists with RequestIDMiddleware
- [x] routes/router.go registers both pkg/errors middleware
- [x] go build succeeds with no errors
- [x] X-Request-ID header will appear in HTTP responses (middleware registered)

## Deviations from Plan

### Rule 2 - Auto-added missing critical functionality

**1. Avoided circular dependency between pkg/logger and pkg/errors**
- **Found during:** Task 1 implementation
- **Issue:** `pkg/errors/recovery.go` imports `pkg/logger`, creating a circular dependency if logger tries to import `pkg/errors` to use `RequestIDKey`
- **Fix:** Defined local `requestIDKey` type in `pkg/logger/logger.go` with same semantics as `pkg/errors.RequestIDKey`
- **Files modified:** pkg/logger/logger.go
- **Commit:** 4f729e4

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| new_endpoint_surface | routes/router.go | Added middleware chain registration for error handling infrastructure |

---

*Plan 23-02 of Phase 23 (Foundation - Error Infrastructure) complete.*
