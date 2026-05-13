# Phase 27 Plan 04: 409 Conflict 自动重试机制 Summary

## 概览

| Field | Value |
|-------|-------|
| Phase | 27 |
| Plan | 04 |
| Subsystem | k8s |
| Status | completed |
| Completed | 2026-05-11T05:50:20Z |
| Duration | ~2 min |
| Executor | sonnet |

## 目标

关闭 K8S-06 Gap：实现 409 Conflict 自动重试机制（前后端同时修复）

K8s 写操作使用 optimistic locking，409 Conflict 时前端自动重新获取最新 resourceVersion 并重试，无需用户手动操作。覆盖 scale/restart/delete 三个 mutation。

## One-liner

实现 K8s 写操作 409 Conflict 自动重试机制：后端添加 resourceVersion 验证，前端 mutations 在 409 时自动 fetchQuery 最新数据并重试。

## Key Files Created/Modified

| File | Change |
|------|--------|
| `services/workload_service.go` | ScaleDeployment/RestartDeployment 添加 resourceVersion 参数和验证逻辑 |
| `controllers/workload_controller.go` | UpdateDeployment 将 req.ResourceVersion 传递给 service 层 |
| `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` | scale/restart/delete mutations 添加 409 自动重试 |

## Decisions Made

- 后端采用 Get + Compare 模式验证 resourceVersion（而非依赖 K8s API 返回 409）
- 前端使用 queryClient.fetchQuery 在每次 mutation 时获取最新 resourceVersion
- 所有 mutations 设置 retry: false 以避免与自定义重试逻辑冲突

## Deviation Documentation

None - plan executed exactly as written.

## Commits

| Hash | Message |
|------|---------|
| `1632a54` | feat(27-04): add resourceVersion validation for 409 Conflict handling |
| `1d347b6` | feat(27-04): implement 409 auto-retry for scale/restart/delete mutations |

## Task Results

| # | Task | Status | Commit |
|---|------|--------|--------|
| 1 | Backend: ScaleDeployment 添加 resourceVersion 验证 | done | `1632a54` |
| 2 | Backend: RestartDeployment 添加 resourceVersion 验证 | done | `1632a54` |
| 3 | Backend: Controller 传递 resourceVersion 给 Service | done | `1632a54` |
| 4 | Frontend: DeploymentDetailPage 实现 409 自动重试 | done | `1d347b6` |

## Verification

- Backend `go build ./services/... ./controllers/...`: PASS (no errors)
- Frontend `npm run build`: DeploymentDetailPage.tsx 无新增错误（其他文件存在 pre-existing errors）
- `grep -n "resourceVersion" services/workload_service.go`: ScaleDeployment 和 RestartDeployment 均包含 resourceVersion 验证逻辑
- `grep -n "retry: false" frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx`: 3 处 retry: false 配置

## Success Criteria

| Criterion | Result |
|-----------|--------|
| Backend: ScaleDeployment 签名包含 resourceVersion 参数 | PASS |
| Backend: RestartDeployment 签名包含 resourceVersion 参数 | PASS |
| Backend: Controller 传递 ResourceVersion 给 Service | PASS |
| Backend: Service 方法在 Patch 前验证 resourceVersion | PASS |
| Frontend: scaleMutation 在 409 时自动 fetchQuery 并重试 | PASS |
| Frontend: restartMutation 在 409 时自动 fetchQuery 并重试 | PASS |
| Frontend: deleteMutation 在 409 时自动 fetchQuery 并重试 | PASS |
| Frontend: mutations 配置 retry: false | PASS |

## Threat Surface Scan

No new security surface introduced. resourceVersion validation is correctness-only.

## Self-Check: PASSED

All commits verified. All files exist at expected paths.
