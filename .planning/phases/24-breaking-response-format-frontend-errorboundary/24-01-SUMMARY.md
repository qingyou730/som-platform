---
phase: "24"
plan: "01"
type: "execute"
subsystem: "backend"
tags:
  - "api"
  - "response-format"
  - "error-handling"
  - "domain-error"
dependency_graph:
  requires: []
  provides:
    - "ERR-FOUNDATION-04"
  affects:
    - "pkg/response/response.go"
    - "routes/router.go"
    - "controllers/*.go"
    - "middleware/*.go"
    - "services/workload_service.go"
tech_stack:
  added:
    - "SuccessResponseMiddleware (response injection)"
    - "responseCapture wrapper (buffer-then-write pattern)"
  patterns:
    - "DomainError as API error carrier"
    - "requestId auto-injection via middleware"
key_files:
  created: []
  modified:
    - "pkg/response/response.go"
    - "routes/router.go"
    - "controllers/admin_controller.go"
    - "controllers/alert_controller.go"
    - "controllers/asset_controller.go"
    - "controllers/script_ctrl.go"
    - "controllers/announcement_controller.go"
    - "controllers/auth_controller.go"
    - "controllers/execution_controller.go"
    - "controllers/monitoring_controller.go"
    - "controllers/host_ctrl.go"
    - "controllers/user_controller.go"
    - "controllers/credential_ctrl.go"
    - "controllers/k8s_controller.go"
    - "controllers/prometheus_config_controller.go"
    - "controllers/workload_controller.go"
    - "controllers/hpa_controller.go"
    - "controllers/menu_controller.go"
    - "middleware/casbin.go"
    - "middleware/recovery.go"
    - "pkg/errors/recovery.go"
    - "routes/prometheus_config_routes.go"
    - "services/workload_service.go"
decisions:
  - "D-01: response.Error(c, httpCode, domainErr) auto-extracts requestId from c.Get(\"request_id\")"
  - "D-02: Four-field format {code, message, data, requestId} for all API responses"
  - "D-03: Success responses get requestId via SuccessResponseMiddleware After() hook"
  - "D-04: DomainError.Code does not appear in response body (only for server-side tracing)"
metrics:
  duration: "~3 minutes"
  completed_date: "2026-05-09"
  tasks_completed: 3
  files_modified: 24
  commits: 3
---

# Phase 24 Plan 01 Summary: Breaking Response Format + Frontend ErrorBoundary

## One-liner

Unified backend API response format to `{code, message, data, requestId}` with DomainError-based error handling and middleware-driven requestId injection.

## What Was Built

### Task 1: Modify pkg/response/response.go
- Changed `Error()` signature to accept `*errors.DomainError` instead of string message
- Error response format: `{code: HTTP状态码, message: DomainError.Message, data: nil, requestId: extracted}`
- Added `SuccessResponseMiddleware` with `responseCapture` wrapper
- `responseCapture.Write()` only buffers during `c.Next()` (NOT write-through)
- `responseCapture.WriteToBody()` writes final body exactly once after `c.Next()` completes
- Success response has `requestId` placeholder field (middleware injects actual value)

### Task 2: Register SuccessResponseMiddleware in router
- Registered `SuccessResponseMiddleware()` after `RequestIDMiddleware()` in `r.Use()` chain
- Migrated `/health/ready` endpoint to use `DomainError` (not string literal)
- Health check error: `errors.New("ERR_HEALTH", "service unavailable", errors.LayerHandler, requestIDStr)`

### Task 3: Migrate all controller response.Error() calls to DomainError
- Migrated 16 controller files to use `DomainError`:
  - `admin_controller`, `alert_controller`, `asset_controller`, `script_ctrl`
  - `announcement_controller`, `auth_controller`, `execution_controller`
  - `monitoring_controller`, `host_ctrl`, `user_controller`, `credential_ctrl`
  - `k8s_controller`, `prometheus_config_controller`, `workload_controller`
  - `hpa_controller`, `menu_controller`
- Migrated `middleware/casbin.go` and `middleware/recovery.go`
- Migrated `pkg/errors/recovery.go` (uses `c.JSON()` directly to avoid import cycle)
- Migrated `routes/prometheus_config_routes.go` inline handlers
- Migrated `services/workload_service.go` (StreamPodLogs method)
- Added `errors` import to all files that need it
- All string literal response.Error calls converted to `errors.New()` calls

## Verification

- `go build ./...` succeeds with no errors
- `grep` confirms zero remaining `response.Error(c, *, "string literal")` calls in controllers/middleware/routes/services

## Deviations from Plan

### Auto-fixed Issues

**[Rule 3 - Blocking Issue] Import cycle resolution**
- **Found during:** Task 1 implementation
- **Issue:** `pkg/response/response.go` imports `pkg/errors` (for DomainError type), but `pkg/errors/recovery.go` imports `pkg/response` (for response.Error). This creates a Go import cycle.
- **Fix:** Modified `pkg/errors/recovery.go` to call `c.JSON()` directly instead of `response.Error()`, bypassing the need to import `pkg/response`. The DomainError is created and used as a data structure, but the JSON response is built inline.
- **Files modified:** `pkg/errors/recovery.go`
- **Commit:** Task 1 commit `0d1001f`

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| threat_flag: information_disclosure | pkg/response/response.go | DomainError.Message exposes Chinese user-facing messages only; internal error details (stack traces, DB errors) not exposed per D-04 |

## Auth Gates

None — no authentication gates encountered during this plan.

## Known Stubs

None — all response.Error calls properly wired with DomainError.

## Commits

| Hash | Message |
|------|---------|
| `0d1001f` | feat(24-01): unify API response format with requestId injection |
| `d595c26` | feat(24-01): register SuccessResponseMiddleware and migrate health endpoint |
| `d5a6bd9` | feat(24-01): migrate all response.Error() calls to DomainError |

## Self-Check

- [x] pkg/response/response.go imports "som-platform/pkg/errors"
- [x] Error() function signature accepts *errors.DomainError
- [x] Error() extracts requestId via c.Get("request_id")
- [x] Success() response contains "requestId" field
- [x] SuccessResponseMiddleware function exists
- [x] responseCapture.Write() only writes to buffer (NOT write-through)
- [x] responseCapture.WriteToBody() writes final body exactly once
- [x] routes/router.go imports "som-platform/pkg/response"
- [x] routes/router.go imports "som-platform/pkg/errors"
- [x] SuccessResponseMiddleware() registered after RequestIDMiddleware
- [x] Health endpoint uses DomainError
- [x] go build ./... succeeds
- [x] All response.Error() calls with string literals migrated

## Self-Check: PASSED
