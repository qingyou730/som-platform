---
status: complete
quick_id: 260508-lt4
slug: execution-history-host-column
description: 执行历史列表增加目标主机名称列
date: 2026-05-08
commit: 575f87b
---

# Summary: 执行历史列表增加目标主机名称列

## Changes

### Backend
- `models/execution.go`: Added `HostNames []string` field to `ExecutionResponse`, added `WithHostNames(*gorm.DB)` method
- `services/execution_svc.go`: Added `ListExecutionResponses()` that populates host names
- `controllers/execution_controller.go`: Switched to use `ListExecutionResponses()`

### Frontend
- `frontend/src/api/operations.ts`: Added `hostNames?: string[]` to `Execution` interface
- `frontend/src/pages/Operations/ExecutionsPage.tsx`: Changed "目标主机数" column to show first host name + " (+N 台)" format

## Verification
- Backend: `go build ./...` ✓
- Frontend: TypeScript compilation in changed files ✓

## Commit
`575f87b` - feat: execution history shows host names instead of count
