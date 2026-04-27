# Phase 10: Frontend Integration - Context

**Gathered:** 2026-04-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 10 delivers: 前端 UI 集成，将 Phase 7/8/9 后端 API（Kubeconfig、WorkloadService、HPAService）集成到 React 前端，提供完整的 K8s 集群管理操作界面。

</domain>

<decisions>
## Implementation Decisions

### 导航与布局
- **D-01:** 侧边栏嵌套菜单
  - K8s 菜单组在主 Layout 侧边栏，支持展开子菜单（集群总览、Workloads、HPA 等）
  - Phase 7 的 ClusterListPage 改造为子页面，入口改为侧边栏菜单

### 状态管理
- **D-02:** kubernetesStore 缓存 Namespace
  - 集群切换后自动选中上次的 Namespace
  - kubernetesStore 增加 `lastNamespace: string | null` 字段

### 错误处理
- **D-03:** 全局错误提示 + 局部降级
  - 网络/500 错误：Ant Design `message.error` 全局提示
  - 404 资源不存在：显示空状态（"暂无 XXX"）
  - 集群离线：显示特殊离线状态（Tag + 提示）

### 加载状态
- **D-04:** Skeleton 骨架屏
  - 使用 Ant Design Skeleton 组件
  - 表格内容区域显示骨架屏，内容加载完成后渐隐

### 详情页结构
- **D-05:** Overview / Events / YAML Tab
  - Pod/Deployment/HPA 详情页使用三个 Tab
  - Overview：主要信息（容器、资源限制、标签等）
  - Events：事件列表（时间、类型、原因、消息）
  - YAML：原始 YAML（可复制）

### Claude's Discretion
- LogViewer Modal 的具体实现细节（流式日志刷新频率、滚动行为）
- HPA 编辑表单的 validation 规则（除 UI-SPEC 已定义的外）
- Namespace 列表为空时的处理
- 分页器的 UI 细节（是否显示总页数）

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### UI Design Contract
- `.planning/phases/10-frontend-integration/10-UI-SPEC.md` — 所有视觉和交互决策

### Prior Phase Context
- `.planning/phases/09-hpa-management/09-CONTEXT.md` — HPA API 决策
- `.planning/phases/08-workload-service-layer/08-CONTEXT.md` — WorkloadService API 决策
- `.planning/phases/07-data-models-kubeconfig-foundation/07-CONTEXT.md` — ClusterRegistry 模式

### Requirements
- `.planning/REQUIREMENTS.md` §K8S — K8s 相关需求（OVERVIEW, WORKLOAD, LOGS, HPA）

### State
- `.planning/STATE.md` — v1.2 K8s 集群管理 milestone

### Existing Code (Frontend)
- `frontend/src/App.tsx` — 路由结构，需要添加 K8s 子路由
- `frontend/src/stores/kubernetesStore.ts` — 需要扩展增加 lastNamespace
- `frontend/src/pages/kubernetes/ClusterListPage.tsx` — 参考组件模式
- `frontend/src/pages/kubernetes/ClusterFormModal.tsx` — 参考组件模式
- `frontend/src/components/kubernetes/ClusterSelector.tsx` — K8s 页面头部组件
- `frontend/src/hooks/useSSE.ts` — SSE hook，需要适配 K8s 日志流
- `frontend/src/api/kubernetes.ts` — API client，Phase 10 需要扩展增加 workload/hpa API

### Existing Code (Backend)
- `services/workload_service.go` — WorkloadService API 端点
- `services/hpa_service.go` — HPAService API 端点
- `controllers/workload_controller.go` — WorkloadController handler
- `controllers/hpa_controller.go` — HPAController handler
- `routes/workload_routes.go` — Workload 路由注册
- `routes/hpa_routes.go` — HPA 路由注册

### API Design (from UI-SPEC)
- Cluster Routes (Phase 7): GET/POST/PUT/DELETE /api/v1/clusters
- Workload Routes (Phase 8): GET /api/v1/k8s/clusters/:cluster_id/...
- HPA Routes (Phase 9): GET/PATCH /api/v1/k8s/clusters/:cluster_id/hpas

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `ClusterSelector.tsx` — 已在使用，需确认是否需要扩展
- `ClusterListPage.tsx` — Table + Ant Design 模式，Phase 10 列表页参考
- `useSSE.ts` — SSE hook，Phase 8 日志流使用 SSE，Phase 10 复用

### Established Patterns
- Ant Design v5 组件库
- TanStack Query `useQuery` + `useMutation` 数据获取
- Zustand store with `persist` middleware (localStorage)
- 统一 API client (`frontend/src/api/client.ts`)
- Table 列表页模式：columns 定义 + pagination + empty state

### Integration Points
- 侧边栏菜单：需要在 MainLayout 中添加 K8s 菜单组
- API 层：需要在 `frontend/src/api/` 下扩展 workload 和 hpa API
- 路由：App.tsx 需要添加 K8s 子路由
- 状态：kubernetesStore 需要扩展增加 lastNamespace

</codebase_context>

<specifics>
## Specific Ideas

### UI-SPEC 已定义的内容
- 页面标题文案：集群总览、Pods、Deployments、Services、ConfigMaps、弹性伸缩
- 状态颜色映射：Running=green, Pending=gold, Failed=red
- 组件清单：ClusterSelector、NamespaceSelector、ResourceTable、PodDetailCard、HPADetailCard、LogViewer
- 布局模式：K8s Page Layout、Detail Page Layout、Log Viewer Modal
- 交互流程：View Pod Logs、Edit HPA、Switch Cluster、Filter by Namespace

### 需要 Phase 10 实现的具体页面
1. `/kubernetes` → 集群管理（改造现有 ClusterListPage 为侧边栏入口）
2. `/kubernetes/overview` → 集群总览（节点、资源统计）
3. `/kubernetes/namespaces/:namespace/pods` → Pod 列表
4. `/kubernetes/namespaces/:namespace/pods/:pod` → Pod 详情
5. `/kubernetes/namespaces/:namespace/deployments` → Deployment 列表
6. `/kubernetes/namespaces/:namespace/deployments/:name` → Deployment 详情
7. `/kubernetes/namespaces/:namespace/services` → Service 列表
8. `/kubernetes/namespaces/:namespace/configmaps` → ConfigMap 列表
9. `/kubernetes/hpa` → HPA 列表
10. `/kubernetes/namespaces/:namespace/hpa/:name` → HPA 详情

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 10-frontend-integration*
*Context gathered: 2026-04-27*
