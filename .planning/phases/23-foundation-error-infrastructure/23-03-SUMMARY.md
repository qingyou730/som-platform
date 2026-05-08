---
phase: "23"
plan: "03"
type: "execute"
subsystem: "controllers"
tags: ["error-handling", "domain-error", "controller", "chinese-messages"]
dependency_graph:
  requires: ["23-01", "23-02"]
  provides: ["DomainError integration in controllers"]
  affects: ["controllers"]
tech_stack:
  added: ["stderrors alias for standard errors package"]
  patterns: ["DomainError Chinese message fallback", "errors.As() pattern"]
key_files:
  modified:
    - path: "controllers/k8s_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/workload_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/hpa_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/auth_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/user_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/menu_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/announcement_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/prometheus_config_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/host_ctrl.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/script_ctrl.go"
      description: "Added DomainError handling, kept special app-level error checks"
    - path: "controllers/credential_ctrl.go"
      description: "Added DomainError handling with Chinese fallback messages"
    - path: "controllers/execution_controller.go"
      description: "Added DomainError handling with Chinese fallback messages"
decisions:
  - "Use stderrors alias to avoid naming conflict between stdlib errors and som-platform/pkg/errors"
  - "400 errors use static Chinese message '请求参数无效' for binding/validation failures"
  - "500 errors use DomainError.Message if available, fallback to '系统内部错误，请稍后重试'"
  - "Keep special application-level error checks in script_ctrl.go (size limit, interpreter validation)"
metrics:
  duration: "~15 minutes"
  completed: "2026-05-08T10:24:00Z"
  tasks_completed: 3
  files_modified: 12
---

# Phase 23 Plan 03 Summary: Controller Layer 改造

## One-liner

改造所有 Controller 层，将直接暴露 err.Error() 替换为中文用户友好的 DomainError 消息，使用 stderrors.As() 模式检查错误类型并返回中文消息。

## Completed Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Update K8s cluster controllers | b7d87f6 | k8s_controller.go, workload_controller.go, hpa_controller.go |
| 2 | Update Auth and User controllers | 7963a52, 4d40cf7 | auth_controller.go, user_controller.go |
| 3 | Update remaining controllers | 8119a40 | menu, announcement, prometheus_config, host, script, credential, execution controllers |

## Task Details

### Task 1: Update K8s cluster controllers (k8s_controller.go, workload_controller.go, hpa_controller.go)
- **Commit:** b7d87f6
- **Files:** controllers/k8s_controller.go (added imports + 2 error handlers), controllers/workload_controller.go (11 error handlers), controllers/hpa_controller.go (3 error handlers)
- **Details:**
  - Added `stderrors "errors"` import alias and `som-platform/pkg/errors` import
  - Replaced `response.Error(ctx, http.StatusInternalServerError, "...: "+err.Error())` with DomainError pattern
  - 400 errors use static "请求参数无效" message

### Task 2: Update Auth and User controllers (auth_controller.go, user_controller.go)
- **Commit:** 7963a52, 4d40cf7
- **Files:** controllers/auth_controller.go (Register, ResetPassword, Login fixed), controllers/user_controller.go (10 methods)
- **Details:**
  - All service errors now use `stderrors.As(err, &domainErr)` pattern
  - Fallback to "系统内部错误，请稍后重试" for non-DomainError
  - Binding errors use "请求参数无效"

### Task 3: Update remaining controllers
- **Commit:** 8119a40
- **Files:** menu_controller.go (4 methods), announcement_controller.go (6 methods), prometheus_config_controller.go (5 methods), host_ctrl.go (4 methods), script_ctrl.go (3 methods + 2 kept special), credential_ctrl.go (4 methods), execution_controller.go (2 methods)
- **Details:**
  - All service errors now use DomainError pattern
  - Special application-level error checks kept in script_ctrl.go per plan:
    - `err.Error() == "script size exceeds 64KB limit"` returns static message
    - `err.Error() == "invalid interpreter: must be one of bash, sh, python3"` returns err.Error()

## Build Verification

- `go build ./controllers/...` - PASSED
- `go build ./...` - PASSED

## Success Criteria

- [x] All 12 controller files have DomainError error handling
- [x] No `response.Error(... "... "+err.Error())` patterns remain (except script_ctrl special cases)
- [x] Build succeeds with no errors
- [x] Chinese error messages used as fallbacks

## Deviations from Plan

### Rule 1 - Auto-fixed import conflict

**1. Standard library errors package naming conflict**
- **Found during:** Task 1 implementation
- **Issue:** Cannot import both `errors` (standard library) and `som-platform/pkg/errors` with same name
- **Fix:** Used `stderrors "errors"` import alias for standard library throughout all controllers
- **Files modified:** All 12 controller files
- **Commit:** b7d87f6

### Rule 2 - Auto-added missing critical functionality

**2. Login ShouldBind error was exposing raw error**
- **Found during:** Task 2 verification
- **Issue:** Login function had `response.Error(c, 400, err.Error())` which was missed during initial update
- **Fix:** Changed to `response.Error(c, 400, "请求参数无效")`
- **Files modified:** controllers/auth_controller.go
- **Commit:** 4d40cf7

## Known Stubs

| File | Line | Reason |
|------|------|--------|
| script_ctrl.go | 114 | Special app-level error check for invalid interpreter - returns err.Error() per plan directive |
| script_ctrl.go | 161 | Special app-level error check for script size limit - returns err.Error() but plan says keep as-is |

## Threat Flags

None - controller error handling changes only affect internal error message formatting.

---

*Plan 23-03 of Phase 23 (Foundation - Error Infrastructure) complete.*
