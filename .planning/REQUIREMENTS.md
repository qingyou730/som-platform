# Requirements: v1.5 Kubernetes 菜单栏全面分页

## Milestone Overview

**Goal:** 为所有 K8s 列表页面添加统一的后端 cursor 分页 + Ant Design Table 分页控件

**Pagination Approach:** K8s API 使用 cursor-based 分页 (limit + continue token)，非 offset 分页

**Key Constraint:** K8s API 不返回 total count，分页控件显示"当前 X 条，未显示 M 条"

---

## Requirements

### Deployment 列表分页

- [ ] **DEPLOY-01**: 后端 WorkloadService.ListDeployments 支持 `limit` 和 `continue` 查询参数
- [ ] **DEPLOY-02**: 后端返回 `DeploymentListResponse{items, continue, remainingItemCount}` 统一结构
- [ ] **DEPLOY-03**: 前端 DeploymentListPage 使用 Ant Design Table `pagination` 配置
- [ ] **DEPLOY-04**: 前端显示"当前显示 N 条，还有 M 条可加载"

### Service 列表分页

- [ ] **SVC-01**: 后端 WorkloadService.ListServices 支持 `limit` 和 `continue` 查询参数
- [ ] **SVC-02**: 后端返回 `ServiceListResponse{items, continue, remainingItemCount}` 统一结构
- [ ] **SVC-03**: 前端 ServiceListPage 使用 Ant Design Table `pagination` 配置
- [ ] **SVC-04**: 前端显示"当前显示 N 条，还有 M 条可加载"

### ConfigMap 列表分页

- [ ] **CM-01**: 后端 WorkloadService.ListConfigMaps 支持 `limit` 和 `continue` 查询参数
- [ ] **CM-02**: 后端返回 `ConfigMapListResponse{items, continue, remainingItemCount}` 统一结构
- [ ] **CM-03**: 前端 ConfigMapListPage 使用 Ant Design Table `pagination` 配置
- [ ] **CM-04**: 前端显示"当前显示 N 条，还有 M 条可加载"

### Secret 列表分页

- [ ] **SEC-01**: 后端 WorkloadService.ListSecrets 支持 `limit` 和 `continue` 查询参数
- [ ] **SEC-02**: 后端返回 `SecretListResponse{items, continue, remainingItemCount}` 统一结构
- [ ] **SEC-03**: 前端 SecretListPage 使用 Ant Design Table `pagination` 配置
- [ ] **SEC-04**: 前端显示"当前显示 N 条，还有 M 条可加载"

### HPA 列表分页

- [ ] **HPA-01**: 后端 HPAService.ListHPA 支持 `limit` 和 `continue` 查询参数
- [ ] **HPA-02**: 后端返回 `HPAListResponse{items, continue, remainingItemCount}` 统一结构
- [ ] **HPA-03**: 前端 HPAListPage 使用 Ant Design Table `pagination` 配置
- [ ] **HPA-04**: 前端显示"当前显示 N 条，还有 M 条可加载"

### Pod 列表分页升级

- [ ] **POD-01**: 前端 PodListPage 将"加载更多"按钮改为 Ant Design Table 分页控件
- [ ] **POD-02**: 前端累计加载的所有 items，保持分页状态
- [ ] **POD-03**: 前端显示"当前显示 N 条，还有 M 条可加载"

---

## Shared Backend Types (NEW)

- [ ] **BACK-01**: 创建统一的 `PaginatedResponse[T]` 类型用于所有 K8s 列表响应
- [ ] **BACK-02**: 类型包含 `items []T`, `continue string`, `remainingItemCount *int64`

---

## Out of Scope

- Offset-based (page/pageSize) 分页 — K8s API 不支持
- 跳转任意页 — K8s cursor 分页不支持
- Total count 显示 — K8s API 不返回此数据
- Continue token 过期处理 — 暂不实现

---

## Traceability

| REQ-ID | Phase | Description |
|--------|-------|-------------|
| BACK-01 | Phase 19 | Shared PaginatedResponse[T] type |
| BACK-02 | Phase 19 | Type fields: items, continue, remainingItemCount |
| DEPLOY-01 | Phase 19 | Backend ListDeployments limit/continue support |
| DEPLOY-02 | Phase 19 | DeploymentListResponse with continue + remainingItemCount |
| DEPLOY-03 | Phase 20, 22 | Controller limit param + Frontend pagination (partial) |
| DEPLOY-04 | Phase 22 | Frontend UX display |
| SVC-01 | Phase 19 | Backend ListServices limit/continue support |
| SVC-02 | Phase 19 | ServiceListResponse with continue + remainingItemCount |
| SVC-03 | Phase 20, 22 | Controller limit param + Frontend pagination (partial) |
| SVC-04 | Phase 22 | Frontend UX display |
| CM-01 | Phase 19 | Backend ListConfigMaps limit/continue support |
| CM-02 | Phase 19 | ConfigMapListResponse with continue + remainingItemCount |
| CM-03 | Phase 20, 22 | Controller limit param + Frontend pagination (partial) |
| CM-04 | Phase 22 | Frontend UX display |
| SEC-01 | Phase 19 | Backend ListSecrets limit/continue support |
| SEC-02 | Phase 19 | SecretListResponse with continue + remainingItemCount |
| SEC-03 | Phase 20, 22 | Controller limit param + Frontend pagination (partial) |
| SEC-04 | Phase 22 | Frontend UX display |
| HPA-01 | Phase 19 | Backend ListHPA limit/continue support |
| HPA-02 | Phase 19 | HPAListResponse with continue + remainingItemCount |
| HPA-03 | Phase 20, 22 | Controller limit param + Frontend pagination (partial) |
| HPA-04 | Phase 22 | Frontend UX display |
| POD-01 | Phase 21 | Frontend PodListPage upgrade to standard pagination |
| POD-02 | Phase 21 | Frontend cumulative items state management |
| POD-03 | Phase 21 | Frontend UX display |

---

*Created: 2026-05-07*
*Updated: 2026-05-07 - Phase mappings added*
