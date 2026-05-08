---
status: complete
quick_id: 260508-lt4
slug: execution-history-host-column
description: 执行历史列表增加目标主机名称列
date: 2026-05-08
commits:
  - 575f87b: feat: execution history shows host names instead of count
  - 1903e68: feat: execution history shows host names (clean version)
  - ca7b516: feat: populate HostName when creating HostExecution records
---

# Summary: 执行历史列表增加目标主机名称列

## Changes

### Backend — ExecutionResponse 增加 HostNames 字段
- `models/execution.go`: Added `HostNames []string` field to `ExecutionResponse`, added `WithHostNames(*gorm.DB)` method
- `services/execution_svc.go`: Added `ListExecutionResponses()` that populates host names
- `controllers/execution_controller.go`: Switched to use `ListExecutionResponses()`

### Backend — HostExecution 填充 HostName
- `services/execution_svc.go`: `SubmitExecution` 创建 `HostExecution` 时填充 `HostName`
- `services/execution_svc.go`: `GetHostExecutions` 回填历史记录的 `HostName`（向后兼容）

### Frontend
- `frontend/src/api/operations.ts`: Added `hostNames?: string[]` to `Execution` interface
- `frontend/src/pages/Operations/ExecutionsPage.tsx`: Changed "目标主机数" column to show first host name + " (+N 台)" format

## Verification
- Backend: `go build ./...` ✓
- Frontend: TypeScript compilation in changed files ✓
- API test: hostNames returns correct values ✓
- Execution detail: hostName returns correct values ✓

## Commits
- `575f87b` - feat: execution history shows host names instead of count
- `1903e68` - feat: execution history shows host names (clean version)
- `ca7b516` - feat: populate HostName when creating HostExecution records
