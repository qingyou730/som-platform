---
phase: "27"
verified: 2026-05-09T00:00:00Z
status: gaps_found
score: 6/7 must-haves verified
overrides_applied: 0
re_verification: false
gaps:
  - truth: "K8s 写操作遇到 409 Conflict 时自动重试"
    status: failed
    reason: "当前实现仅显示手动重试按钮，未实现自动重试机制。resourceVersion 被发送但后端未用于 optimistic locking 验证。"
    artifacts:
      - path: "frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx"
        issue: "onError handler 仅显示 message.error() 和手动刷新按钮，无自动重试逻辑"
      - path: "services/workload_service.go"
        issue: "ScaleDeployment/RestartDeployment 未使用 resourceVersion 进行 optimistic locking 验证"
    missing:
      - "409 Conflict 时的自动重试逻辑（fetch 最新 resourceVersion 后重试）"
      - "后端 service 层应验证 resourceVersion 是否匹配当前资源的 resourceVersion"
deferred: []
---

# Phase 27: K8s 详情页与操作 Verification Report

**Phase Goal:** 用户可以查看 K8s 资源详情并进行写操作（扩缩容、重启、删除），所有删除操作带二次确认

**Verified:** 2026-05-09

**Status:** gaps_found

**Re-verification:** No - initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | 用户可以在 Service 详情页查看名称、命名空间、类型、标签、选择器、端口映射、关联 Pod | VERIFIED | ServiceDetailPage.tsx (430 行) 包含所有字段展示：名称(218)、命名空间(219)、类型(220-225)、ClusterIP(226)、标签(234-238)、选择器(247-252)、端口映射(264-268) |
| 2 | 用户可以从 Service 详情页跳转至关联的 Pod 列表 | VERIFIED | ServiceDetailPage.tsx 使用 labelSelector 过滤关联 Pod (lines 61-71)，Table onRow 跳转到 PodDetailPage (lines 311-325) |
| 3 | 用户可以在 Deployment 详情页对 Deployment 进行扩缩容（设置副本数） | VERIFIED | scaleMutation (DeploymentDetailPage.tsx:48)，PATCH 路由 (workload_routes.go:35)，ScaleDeployment service 方法 (workload_service.go:892) |
| 4 | 用户可以在 Deployment 详情页重启 Deployment（删除 Pod 触发重建） | VERIFIED | restartMutation (DeploymentDetailPage.tsx:69)，RestartDeployment 使用 kubectl.kubernetes.io/restartedAt annotation (workload_service.go:917)，支持 restart-rolling 和 restart-fast 两种模式 (controller lines 352-421) |
| 5 | 用户可以在 Deployment/Pod/Service 详情页删除资源（带二次确认，需输入资源名称） | VERIFIED | 所有三个页面均有 deleteMutation；DeleteConfirmModal.tsx:24 要求 `inputValue === resourceName` 精确匹配，确认按钮 disabled 直到名称匹配 |
| 6 | 删除操作前显示影响范围（如"将删除 N 个 Pod"） | VERIFIED | DeleteConfirmModal.tsx:66-71 显示 affectedCount Alert；DeploymentDetailPage 传入 affectedPodCount (539)，PodDetailPage 传入 affectedCount=1 (374)，ServiceDetailPage 传入 affectedCount=0 (425) |
| 7 | K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试 | FAILED | Frontend 发送 resourceVersion (DeploymentDetailPage.tsx:53,73)；Backend 接受 ResourceVersion (controller:301)；但后端未验证 resourceVersion，且前端仅显示手动刷新按钮，无自动重试 |

**Score:** 6/7 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/pages/Kubernetes/ServiceDetailPage.tsx` | Service 详情页，200+ 行 | VERIFIED | 430 行，包含全字段展示、关联 Pod 列表、YAML 视图 |
| `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` | Deployment 操作页面 | VERIFIED | 包含 scaleMutation、restartMutation、deleteMutation，409 Conflict Banner |
| `frontend/src/pages/Kubernetes/PodDetailPage.tsx` | Pod 删除功能 | VERIFIED | 包含 deleteMutation、DeleteConfirmModal、409 Conflict Banner |
| `frontend/src/components/kubernetes/DeleteConfirmModal.tsx` | 可复用删除确认组件，60+ 行 | VERIFIED | 87 行，精确名称匹配、affectedCount 显示、isDeleting 状态 |
| `services/workload_service.go` | ScaleDeployment, RestartDeployment, DeleteDeployment, DeletePod, DeleteService, CountDeploymentPods | VERIFIED | ScaleDeployment (892), RestartDeployment (917), DeleteDeployment (949), DeletePod (985), DeleteService (1000), CountDeploymentPods (964) |
| `controllers/workload_controller.go` | UpdateDeployment, DeleteDeployment, DeletePod, DeleteService | VERIFIED | UpdateDeployment (305), DeleteDeployment (429), DeletePod (201), DeleteService (526) |
| `routes/workload_routes.go` | PATCH/DELETE 路由 | VERIFIED | PATCH deployments/:deployment (35), DELETE pods/:pod (29), DELETE services/:service (41), DELETE deployments/:deployment (36) |
| `frontend/src/api/kubernetes.ts` | API 方法 | VERIFIED | getService (371), updateDeployment (325), deleteDeployment (335), deletePod (339), deleteService (343), countDeploymentPods (347) |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| DeploymentDetailPage.tsx | workload_service.go | scaleMutation -> k8sApi.updateDeployment -> PATCH /deployments/:deployment | WIRED | 调用链完整 |
| DeploymentDetailPage.tsx | workload_service.go | restartMutation -> k8sApi.updateDeployment -> PATCH /deployments/:deployment | WIRED | 支持 restart-rolling/restart-fast |
| DeploymentDetailPage.tsx | DeleteConfirmModal | deleteMutation -> affectedPodCount query | WIRED | countDeploymentPods API 调用正确 |
| PodDetailPage.tsx | DeleteConfirmModal | deleteMutation -> k8sApi.deletePod | WIRED | affectedCount=1 |
| ServiceDetailPage.tsx | DeleteConfirmModal | deleteMutation -> k8sApi.deleteService | WIRED | affectedCount=0 |
| ServiceDetailPage.tsx | Pod list | labelSelector -> k8sApi.listPods | WIRED | 关联 Pod 过滤正确 |
| App.tsx | ServiceDetailPage.tsx | Route: namespaces/:namespace/services/:service | WIRED | 路由注册正确 (App.tsx:78) |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| ServiceDetailPage.tsx | svc (service detail) | k8sApi.getService -> GET /namespaces/:namespace/services/:service | Yes | FLOWING |
| ServiceDetailPage.tsx | relatedPods | k8sApi.listPods with labelSelector | Yes | FLOWING |
| DeploymentDetailPage.tsx | affectedPodCount | k8sApi.countDeploymentPods (fieldSelector) | Yes | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Go services build | `go build ./services/...` | No output (success) | PASS |
| Go controllers build | `go build ./controllers/...` | No output (success) | PASS |
| Go routes build | `go build ./routes/...` | No output (success) | PASS |
| DeleteConfirmModal name match | grep "inputValue === resourceName" DeleteConfirmModal.tsx | Found at line 24 | PASS |
| 409 Conflict error handling | grep "err?.response?.status === 409" DeploymentDetailPage.tsx | Found at lines 61, 81, 97 | PASS |
| affectedCount warning | grep "affectedCount.*删除" DeleteConfirmModal.tsx | Found at line 69 | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| K8S-01 | 27-01 | 用户可以查看 Service 详情页，包括名称、命名空间、类型、标签、选择器、端口映射、关联 Pod | SATISFIED | ServiceDetailPage.tsx 包含所有字段 (218-268行) |
| K8S-02 | 27-01 | 用户可以从 Service 详情页跳转至关联的 Pod 列表 | SATISFIED | Table onRow navigate to PodDetailPage (lines 311-325) |
| K8S-03 | 27-02 | 用户可以在 Deployment 详情页对 Deployment 进行扩缩容 | SATISFIED | scaleMutation + PATCH route + ScaleDeployment |
| K8S-04 | 27-02 | 用户可以在 Deployment 详情页重启 Deployment | SATISFIED | restartMutation + RestartDeployment with annotation |
| K8S-05 | 27-02 | 用户可以在 Deployment 详情页删除 Deployment（带二次确认） | SATISFIED | deleteMutation + DeleteConfirmModal |
| K8S-06 | 27-02 | K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试 | BLOCKED | Frontend sends resourceVersion but backend doesn't validate it; NO automatic retry - only manual refresh button |
| K8S-07 | 27-03 | 用户可以在 Pod 详情页删除 Pod（带二次确认） | SATISFIED | PodDetailPage deleteMutation + DeleteConfirmModal |
| K8S-08 | 27-03 | 用户可以在 Service 详情页删除 Service（带二次确认） | SATISFIED | ServiceDetailPage deleteMutation + DeleteConfirmModal |
| K8S-09 | 27-02, 27-03 | 所有删除操作要求用户在确认对话框中输入资源名称进行二次确认 | SATISFIED | DeleteConfirmModal requires exact name match (inputValue === resourceName) |
| K8S-10 | 27-02, 27-03 | 删除操作前显示操作影响的范围 | SATISFIED | affectedCount prop shows warning Alert before deletion |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx | 515 | 409 Banner shows for ALL errors, not just 409 | WARNING | Banner message "资源已被其他操作修改" shows for non-409 errors (e.g., network errors) |
| services/workload_service.go | 892-945 | ScaleDeployment/RestartDeployment accept resourceVersion param but don't use it | WARNING | Optimistic locking is partially implemented - metadata sent but not enforced |

### Human Verification Required

None - all verifiable behaviors confirmed through code inspection.

### Gaps Summary

**Gap 1: K8S-06 自动重试未实现 (BLOCKER)**

成功标准要求 "K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试"，但当前实现：

1. **Frontend 行为**: 409 Conflict 时显示 `message.error('资源已被其他操作修改，请刷新后重试')` 和手动刷新按钮，无自动重试逻辑 (DeploymentDetailPage.tsx lines 61-66, 81-86, 97-102)

2. **Backend 行为**: `UpdateDeploymentRequest` 接受 `ResourceVersion` 字段 (controller:301)，但 `ScaleDeployment` 和 `RestartDeployment` 方法完全忽略此参数，未用于 optimistic locking 验证

**实际实现**:
- 发送 resourceVersion 作为 PATCH 请求体的一部分 (前端 ✅)
- 后端接受 resourceVersion 但不验证 (后端 ❌)
- 409 Conflict 时手动重试而非自动重试 (前端 ❌)

**缺失功能**:
1. 409 Conflict 发生后的自动重试逻辑（fetch 最新 resourceVersion，重新构建 patch，重试）
2. 后端 service 层应验证请求中的 resourceVersion 是否匹配当前资源的 metadata.resourceVersion

**建议修复方案**:
- 方案 A (前端): 在 onError 捕获 409 后，先 GET 最新 deployment 获取新 resourceVersion，然后重新发送 PATCH 请求
- 方案 B (后端): service 方法接受 resourceVersion 参数，调用 K8s API 前验证是否匹配，409 时返回明确错误码让前端重试

---

_Verified: 2026-05-09_

_Verifier: Claude (gsd-verifier)_
