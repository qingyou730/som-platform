# Phase 21: Frontend Pagination Hooks + PodListPage - Context

**Gathered:** 2026-05-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 21 delivers: 创建可复用分页 Hook + PodListPage 从"加载更多"升级为 Ant Design Table 分页控件。

**Scope:**
- 创建 `useK8sPaginatedList<T>` 泛型 hook，管理 continue token 状态和累计 items
- PodListPage 使用 `useK8sPaginatedList` + Ant Design Table `pagination` prop
- PodListPage 显示"当前显示 N 条，还有 M 条可加载"（Table pagination showTotal 插槽）

**This phase does NOT include:**
- Deployment/Service/ConfigMap/Secret/HPA 页面分页 (Phase 22)
- API client 的 pagination options 更新（listDeployments 等暂不需要分页）
- Continue token 过期处理 (v2)

</domain>

<decisions>
## Implementation Decisions

### Hook 架构
- **D-01:** 创建 `useK8sPaginatedList<T>` 泛型 hook
  - 理由：一个 hook 通用于所有 K8s 资源类型，符合 Phase 19 计划中的设计方向
  - 管理 continue token 状态和累计 items 数组
  - 返回 items[], isLoading, loadMore, hasMore, remaining

### 累计 Items 状态管理
- **D-02:** Hook 内部维护累计 items[] 数组
  - `loadMore()` 时累加新 items 到内部数组
  - 外部 caller 只需读取 items，不需要自己管理累加逻辑
  - 理由：简化调用方，Phase 22 的其他页面复用时改动最小

### PodListPage 分页控件
- **D-03:** Ant Design Table `pagination` prop 配置 `{ total, pageSize }`
  - `current` 不使用（cursor 分页不支持跳页）
  - 分页控件只用于显示信息，用户点击"下一页"实际是 loadMore
  - 理由：保持与 Ant Design Table 的标准集成

### UX 文本显示
- **D-04:** 使用 Table pagination `showTotal` 插槽显示"当前 N 条，还有 M 条可加载"
  - 位置：Table footer 右侧
  - 理由：自然融入 Table 分页控件，不额外占空间

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/19-backend-pagination-infrastructure/19-CONTEXT.md` — D-01: 默认 limit=20, D-02: PaginatedResponse[T] 泛型, D-04: continue token 无效返回空列表
- `.planning/phases/20-controller-updates/20-CONTEXT.md` — D-02: Controller 参数解析模式与 ListPods 一致

### Requirements
- `.planning/REQUIREMENTS.md` §v1.5 — POD-01, POD-02, POD-03

### Existing Code
- `frontend/src/pages/Kubernetes/PodListPage.tsx` — 当前"加载更多"模式，参考改造
- `frontend/src/api/kubernetes.ts` — k8sApi.listPods 已支持 pagination options
- `services/workload_types.go` — PaginatedResponse[T] 类型定义（Phase 19）

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `PodListPage.tsx` — 当前实现需要改造，分页 hook 完成后调用方简单
- `k8sApi.listPods` — 已支持 `{ limit, continueToken, fieldSelector, labelSelector }`

### Established Patterns
- TanStack Query (`useQuery`) — 现有数据获取方式
- Ant Design Table — 现有表格组件，`pagination` prop 可配置
- Cursor 分页 (limit + continue token) — Phase 19/20 已建立

### Integration Points
- `useK8sPaginatedList` hook → PodListPage → Table pagination prop
- Phase 22 其他页面复用相同 hook 模式

</codebase_context>

<specifics>
## Specific Ideas

- Hook 应在 `frontend/src/hooks/` 目录
- PodListPage 改造：移除 `continueToken` state，移除"加载更多" Button，改用 `pagination={{ total: shown + remaining }}`
- Table `showTotal` 示例：`showTotal: (total, range) => \`当前 ${range[0]}-${range[1]} 条，还有 ${remaining} 条\` `

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

API client 更新 listDeployments 等接受 pagination options defer 到 Phase 22。

</deferred>

---

*Phase: 21-frontend-pagination-hooks-podlistpage*
*Context gathered: 2026-05-07*
