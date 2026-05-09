# Phase 27: K8s 详情页与操作 - Context

**Gathered:** 2026-05-09
**Status:** Ready for planning

## Phase Boundary

用户可以查看 K8s 资源（Service/Deployment/Pod）详情页，并进行写操作（扩缩容、重启、删除）。所有删除操作带二次确认（输入资源名称）。K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重新获取最新数据，用户手动触发重试。

## Implementation Decisions

### Service 详情页

- **D-01:** Service 详情页使用**独立页面**路由 `/kubernetes/services/:namespace/:name`，而非侧边抽屉，支持 URL 分享和刷新
- **D-02:** 详情页**全字段展示**：名称/命名空间/类型/ClusterIP/标签/选择器/端口映射
- **D-03:** 关联 Pod 使用 **Pod 列表 Table** 内嵌在详情页，实时反映 selector，点击行跳转 Pod 详情页

### Deployment 操作入口

- **D-04:** 操作按钮（扩缩容/重启/删除）放在**页面头部**，与「返回」按钮同行，与 Tab 栏平行
- **D-05:** 扩缩容使用**数字输入框 + 按钮**交互，显示当前副本数，支持 +/- 或直接输入
- **D-06:** 重启 Deployment 提供**两种模式**：
  - 快速重启：删除全部 Pod，K8s 自动重建
  - 滚动重启（RollingRestart）：K8s 原生滚动式重启，更安全

### Pod 详情页

- **D-07:** Pod 详情页新增**删除按钮**（K8S-07）
- **D-08:** 已有「查看日志」按钮（LogViewer 组件），日志实时刷新能力为**扩展需求**，不在本阶段 scope 内

### 删除确认交互

- **D-09:** 删除二次确认弹窗设计：
  - 顶部显示影响范围（如「将删除 3 个 Pod」）
  - 中间输入框要求**输入资源名称**进行二次确认
  - 输入名称与资源名匹配后才解锁「确认删除」按钮

### Service 操作

- **D-10:** Service 详情页新增**删除按钮**（K8S-08）
- **D-11:** Service YAML 编辑/修改为 deferred idea，不在 Phase 27 scope 内

### 409 Conflict 处理

- **D-12:** 遇到 409 Conflict 时，显示**手动重试按钮**，不自动重试
- **D-13:** 点击重试时，前端**自动重新获取最新 resourceVersion**，再提交更新（对用户透明）

## Canonical References

Downstream agents MUST read these before planning or implementing.

### Project Standards
- `.planning/ROADMAP.md` § Phase 27 — K8S-01~K8S-10 requirements
- `.planning/REQUIREMENTS.md` — v2.1 milestone requirements
- `.planning/PROJECT.md` — 技术栈约束（Go/Gin, React/TailwindCSS, client-go）

### Backend Patterns
- `services/workload_service.go` — 现有 WorkloadService（read-only），Phase 27 需扩展 write 操作
- `services/workload_types.go` — K8s response types

### Frontend Patterns
- `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` — 现有只读详情页，需扩展操作按钮
- `frontend/src/pages/Kubernetes/PodDetailPage.tsx` — 现有 Pod 详情页，需扩展删除按钮
- `frontend/src/pages/Kubernetes/ServiceListPage.tsx` — 列表页参考，需新建 ServiceDetailPage
- `frontend/src/api/kubernetes.ts` — 现有 API client，需扩展 mutation API
- `frontend/src/stores/kubernetesStore.ts` — Kubernetes store
- `frontend/src/hooks/useK8sPaginatedList.ts` — 分页列表 hook

### No external specs — requirements fully captured in decisions above

## Existing Code Insights

### Reusable Assets
- **LogViewer component** (`frontend/src/components/kubernetes/LogViewer.tsx`): Pod 日志查看组件，已在 PodDetailPage 使用
- **ClusterSelector** (`frontend/src/components/kubernetes/ClusterSelector.tsx`): 集群选择器，可复用
- **useK8sPaginatedList hook**: 分页列表状态管理，已在所有 K8s 列表页使用
- **Ant Design**: UI 组件库（Modal, Table, Descriptions, Card, Tabs, Tag）

### Established Patterns
- **Detail page structure**: Tabs 布局（概览/事件/YAML），Skeleton loading，message 反馈
- **API pattern**: TanStack Query `useQuery` + `useMutation`，乐观更新可选
- **Response format**: `{code, message, data}` 统一格式

### Integration Points
- **Backend route**: `/k8s/clusters/:clusterId/namespaces/:namespace/deployments/:name` 等需扩展 PATCH/DELETE
- **Frontend route**: `App.tsx` 中的 React Router 路由配置需添加 Service 详情页路由

## Specific Ideas

- 删除弹窗参考阿里云控制台风格：影响范围描述 + 名称输入确认
- 操作按钮放在页面头部，与页面标题同行，操作感更自然
- Pod 日志实时刷新按钮（扩展需求）: 在 LogViewer 中添加自动刷新切换

## Deferred Ideas

- **Service YAML 编辑/修改**: 不在 Phase 27 scope 内（ROADMAP 只有 K8S-08 删除 Service）
- **Pod 日志实时刷新按钮**: 当前 LogViewer 已支持查看日志，实时刷新为功能增强，建议后续 phase
- **Pod 详情页增加日志实时刷新**: 用户提及的扩展需求

---

*Phase: 27-K8s*
*Context gathered: 2026-05-09*
