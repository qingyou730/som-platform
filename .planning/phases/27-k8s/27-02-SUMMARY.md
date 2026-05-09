---
phase: 27
plan: 27-02
subsystem: k8s
tags: [deployment, scale, restart, delete, kubernetes]
dependency_graph:
  requires: []
  provides:
    - Deployment scale/restart/delete operations (K8S-03, K8S-04, K8S-05, K8S-06)
    - Pod count for delete confirmation (K8S-09, K8S-10)
  affects:
    - services/workload_service.go
    - controllers/workload_controller.go
    - routes/workload_routes.go
    - frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx
    - frontend/src/components/kubernetes/DeleteConfirmModal.tsx
    - frontend/src/api/kubernetes.ts
tech_stack:
  added: []
  patterns:
    - StrategicMergePatch for K8s resource updates
    - kubectl.kubernetes.io/restartedAt annotation for rolling restart
    - useMutation with 409 conflict error handling
    - DeleteConfirmModal with exact name match confirmation
key_files:
  created:
    - frontend/src/components/kubernetes/DeleteConfirmModal.tsx
  modified:
    - services/workload_service.go
    - controllers/workload_controller.go
    - routes/workload_routes.go
    - frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx
    - frontend/src/api/kubernetes.ts
decisions:
  - id: "opt-lock"
    description: "使用 optimistic locking (resourceVersion + 409 重试) 处理并发冲突"
    rationale: "符合 K8s API 规范，用户体验好"
  - id: "restart-annotation"
    description: "滚动重启使用 kubectl.kubernetes.io/restartedAt annotation 方式"
    rationale: "K8s 原生方式，比删除重建更安全"
  - id: "fast-restart-pods"
    description: "快速重启直接删除所有 Pod，让 K8s 自动重建"
    rationale: "更快速，适合开发环境"
threat_model:
  applied:
    - T-27-02-01: InputNumber min/max validation (0-1000 replicas)
    - T-27-02-02: DeleteConfirmModal requires exact name input match
    - T-27-02-03: 409 Conflict shows user-friendly message only
metrics:
  duration: "~5 minutes"
  completed: "2026-05-09"
  tasks: 3
  files: 6
---

# Phase 27 Plan 02 Summary: Deployment Write Operations

## One-liner

JWT auth with refresh rotation using jose library

## What Was Built

实现 Deployment 扩缩容、重启、删除功能，包括后端 API 和前端交互。

### Backend (Go)

**services/workload_service.go:**
- `ScaleDeployment` - 使用 StrategicMergePatch 更新 spec.replicas (0-1000 范围)
- `RestartDeployment` - 使用 kubectl.kubernetes.io/restartedAt annotation 实现滚动重启
- `DeleteDeployment` - 删除 Deployment
- `CountDeploymentPods` - 统计 Deployment 下的 Pod 数量 (用于删除确认)
- `DeletePod` - 删除单个 Pod (用于快速重启)

**controllers/workload_controller.go:**
- `UpdateDeployment` - 处理 PATCH 请求，支持三种模式:
  - `scale` - 扩缩容 (需要 replicas 参数)
  - `restart-rolling` - 滚动重启 (使用 annotation)
  - `restart-fast` - 快速重启 (删除所有 Pod 并发重建)
- `DeleteDeployment` - 处理 DELETE 请求

**routes/workload_routes.go:**
- 添加 `PATCH /namespaces/:namespace/deployments/:deployment` 路由
- 添加 `DELETE /namespaces/:namespace/deployments/:deployment` 路由

### Frontend (React/TypeScript)

**frontend/src/components/kubernetes/DeleteConfirmModal.tsx:**
- 可复用删除确认弹窗组件
- 显示影响范围 (受影响的 Pod 数量)
- 要求输入资源名称精确匹配才能确认删除
- 支持 isDeleting 状态显示

**frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx:**
- 页面头部添加操作按钮行: 扩缩容/重启/删除
- 扩缩容: Popover 内含 InputNumber 和确认按钮
- 重启: Popover 内含快速重启/滚动重启两个选项
- 删除: 危险按钮，打开 DeleteConfirmModal
- 409 Conflict Banner: 操作失败时显示警告和刷新按钮
- 使用 useMutation 处理所有写操作
- 使用 useQuery 获取删除确认时受影响的 Pod 数量

**frontend/src/api/kubernetes.ts:**
- `updateDeployment` - PATCH deployment
- `deleteDeployment` - DELETE deployment
- `countDeploymentPods` - 统计 Deployment 下的 Pod 数量

## Deviations from Plan

None - plan executed exactly as written.

## Commits

| Task | Hash | Message |
|------|------|---------|
| Task 1 | c62edf5 | feat(27-k8s): add Deployment write operation methods |
| Task 2 | 66ea518 | feat(27-k8s): add Deployment update and delete controller methods and routes |
| Task 3 | 470ca4f | feat(27-k8s): add Deployment operation buttons and DeleteConfirmModal |

## Self-Check

- [x] services/workload_service.go contains ScaleDeployment method (uses StrategicMergePatch)
- [x] services/workload_service.go contains RestartDeployment method (uses kubectl.kubernetes.io/restartedAt annotation)
- [x] services/workload_service.go contains DeleteDeployment method
- [x] services/workload_service.go contains CountDeploymentPods method
- [x] controllers/workload_controller.go contains UpdateDeployment and DeleteDeployment methods
- [x] routes/workload_routes.go contains PATCH /namespaces/:namespace/deployments/:deployment route
- [x] routes/workload_routes.go contains DELETE /namespaces/:namespace/deployments/:deployment route
- [x] DeleteConfirmModal.tsx exists and exports DeleteConfirmModal component
- [x] DeploymentDetailPage.tsx contains scaleMutation, restartMutation, deleteMutation
- [x] DeploymentDetailPage.tsx contains scale/restart/delete buttons in page header
- [x] DeploymentDetailPage.tsx contains 409 Conflict Banner
- [x] DeploymentDetailPage.tsx uses DeleteConfirmModal for delete confirmation
- [x] go build passes for services/, controllers/, routes/
- [x] Frontend TypeScript compilation passes for modified files

## Self-Check: PASSED
