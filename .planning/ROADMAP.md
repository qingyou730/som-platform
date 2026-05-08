# Roadmap: v1.5 Kubernetes 菜单栏全面分页

## Overview

**Milestone:** v1.5 Kubernetes 菜单栏全面分页
**Goal:** 为所有 K8s 列表页面添加统一的后端 cursor 分页 + Ant Design Table 分页控件
**Granularity:** coarse
**Phases:** 4

## Phases

- [x] **Phase 19: Backend Pagination Infrastructure** - 共享分页类型 + WorkloadService 方法更新 (completed 2026-05-07)
- [x] **Phase 20: Controller Updates** - 所有 5 个资源的 limit 参数解析 (completed 2026-05-07)
- [x] **Phase 21: Frontend Pagination Hooks + PodListPage** - 分页 Hooks + Pod 页面升级 (1/1 plans complete)
- [x] **Phase 22: Remaining Page Components** - Deployment/Service/ConfigMap/Secret/HPAListPage (completed 2026-05-08)

## Phase Details

### Phase 19: Backend Pagination Infrastructure

**Goal:** 后端 WorkloadService/HPAService 支持 limit/continue 分页，所有 List 响应使用统一分页结构

**Depends on:** Nothing

**Requirements:** BACK-01, BACK-02, DEPLOY-01, DEPLOY-02, SVC-01, SVC-02, CM-01, CM-02, SEC-01, SEC-02, HPA-01, HPA-02

**Success Criteria** (what must be TRUE):
1. PaginatedResponse[T] 泛型类型存在于 services/workload_types.go，包含 items, continue, remainingItemCount 字段
2. ListDeployments(limit, continue) 接受分页参数并返回带 continue token 和 remainingItemCount 的响应
3. ListServices(limit, continue) 接受分页参数并返回带 continue token 和 remainingItemCount 的响应
4. ListConfigMaps(limit, continue) 接受分页参数并返回带 continue token 和 remainingItemCount 的响应
5. ListSecrets(limit, continue) 接受分页参数并返回带 continue token 和 remainingItemCount 的响应
6. ListHPA(limit, continue) 接受分页参数并返回带 continue token 和 remainingItemCount 的响应

**Plans:** 3/3 plans complete

Plans:
- [x] 19-01-PLAN.md — Create PaginatedResponse[T] generic type
- [x] 19-02-PLAN.md — Update WorkloadService List methods (Deployments, Services, ConfigMaps, Secrets)
- [x] 19-03-PLAN.md — Update HPAService ListHPAs with pagination

### Phase 20: Controller Updates

**Goal:** Controller 层正确解析 limit 查询参数并传递给 Service 层

**Depends on:** Phase 19

**Requirements:** DEPLOY-03 (partial), SVC-03 (partial), CM-03 (partial), SEC-03 (partial), HPA-03 (partial)

**Success Criteria** (what must be TRUE):
1. Deployment 列表 API 接受 limit 查询参数，正确传递给 WorkloadService
2. Service 列表 API 接受 limit 查询参数，正确传递给 WorkloadService
3. ConfigMap 列表 API 接受 limit 查询参数，正确传递给 WorkloadService
4. Secret 列表 API 接受 limit 查询参数，正确传递给 WorkloadService
5. HPA 列表 API 接受 limit 查询参数，正确传递给 HPAService

**Plans:** 1/1 plans complete

Plans:
- [x] 20-01-PLAN.md — Update 5 Controller handlers with limit/continue parsing

### Phase 21: Frontend Pagination Hooks + PodListPage

**Goal:** 创建可复用的分页 Hooks，PodListPage 从"加载更多"升级为标准分页控件

**Depends on:** Phase 20

**Requirements:** POD-01, POD-02, POD-03

**Success Criteria** (what must be TRUE):
1. useK8sPaginatedList Hook 管理 continue token 状态和获取逻辑
2. PodListPage 使用 Ant Design Table pagination 替代"加载更多"按钮
3. PodListPage 正确显示累计加载的 items 数量
4. PodListPage 显示"当前显示 N 条，还有 M 条可加载"文本

**Plans:** 1/1 plans complete

Plans:
- [x] 21-01-PLAN.md — useK8sPaginatedList hook + PodListPage upgrade

**UI hint:** yes

### Phase 22: Remaining Page Components

**Goal:** 所有 5 个剩余列表页使用标准 Ant Design Table 分页控件

**Depends on:** Phase 21

**Requirements:** DEPLOY-03 (partial), DEPLOY-04, SVC-03 (partial), SVC-04, CM-03 (partial), CM-04, SEC-03 (partial), SEC-04, HPA-03 (partial), HPA-04

**Success Criteria** (what must be TRUE):
1. DeploymentListPage 使用 Ant Design Table 分页，显示加载进度文本
2. ServiceListPage 使用 Ant Design Table 分页，显示加载进度文本
3. ConfigMapListPage 使用 Ant Design Table 分页，显示加载进度文本
4. SecretListPage 使用 Ant Design Table 分页，显示加载进度文本
5. HPAListPage 使用 Ant Design Table 分页，显示加载进度文本
6. 所有页面在 namespace 筛选变更时重置分页状态

**Plans:** 2/2 plans complete

Plans:
- [x] 22-01-PLAN.md — Update kubernetes.ts API client with pagination support
- [x] 22-02-PLAN.md — Refactor 5 list pages (Deployment, Service, ConfigMap, Secret, HPA)

**UI hint:** yes

---

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 19. Backend Pagination Infrastructure | 3/3 | Complete    | 2026-05-07 |
| 20. Controller Updates | 1/1 | Complete    | 2026-05-07 |
| 21. Frontend Pagination Hooks + PodListPage | 1/1 | Complete    | 2026-05-07 |
| 22. Remaining Page Components | 2/2 | Complete    | 2026-05-08 |

## Coverage

**Requirements:** 26 total

| Phase | Requirements |
|-------|--------------|
| Phase 19 | BACK-01, BACK-02, DEPLOY-01, DEPLOY-02, SVC-01, SVC-02, CM-01, CM-02, SEC-01, SEC-02, HPA-01, HPA-02 |
| Phase 20 | DEPLOY-03 (partial), SVC-03 (partial), CM-03 (partial), SEC-03 (partial), HPA-03 (partial) |
| Phase 21 | POD-01, POD-02, POD-03 |
| Phase 22 | DEPLOY-03 (partial), DEPLOY-04, SVC-03 (partial), SVC-04, CM-03 (partial), CM-04, SEC-03 (partial), SEC-04, HPA-03 (partial), HPA-04 |

**Coverage:** 26/26 requirements mapped

## Notes

- K8s API 使用 cursor pagination (limit + continue)，非 offset 分页
- K8s API 不返回 total count，分页控件显示"当前 X 条，未显示 M 条"
- Pod 已有后端分页实现，只需前端升级
- Continue token 过期处理暂不实现 (v2 范围)

---

*Created: 2026-05-07*
