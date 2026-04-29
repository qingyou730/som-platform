# Phase 16: Frontend Hooks & Components - Context

**Gathered:** 2026-04-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 16 delivers: 用户管理 UI 所需的 hooks 和可复用组件，供 Phase 17 集成到用户列表页面。

**This phase does NOT include:**
- 用户列表页面集成（属于 Phase 17）
- 导航菜单配置（属于 Phase 17）
- 状态 Tab 筛选逻辑（属于 Phase 17）

</domain>

<decisions>
## Implementation Decisions

### Hook API 设计

- **D-20:** `useUsers({ status, page, pageSize })` — options object 参数结构
  - 支持 `status` 筛选: `pending` | `approved` | `rejected` | undefined（全部）
  - 支持分页参数
  - 理由: options object 清晰可扩展，Phase 17 分页时无需改变调用方式

- **D-21:** `useRoles()` — 无参数，返回角色列表
  - 调用 `GET /roles?isActive=true`（仅激活角色）
  - 理由: 角色授权只应选择激活角色

- **D-22:** `useApprovalHistory(userId)` — 单用户审批记录
  - 调用 `GET /users/:id/approval-records`
  - 参数: userId（数字）
  - 理由: Phase 15 API 支持按用户查询

- **D-23:** `useAssignRole()` — mutation hook
  - 调用 `POST /users/:id/role` 或 `PUT /users/:id/role`（取决于 Phase 15 API 定义）
  - onSuccess: 精确 invalidate + refetch
  - 理由: 精确刷新相关数据，避免不必要请求

### 缓存策略

- **D-24:** `useRoles` — `staleTime: Infinity`
  - 角色列表几乎不变，永久缓存

- **D-25:** `useUsers` — `staleTime: 1min`
  - 用户列表可能变化，1分钟缓存平衡性能和实时性

- **D-26:** `useApprovalHistory` — `staleTime: 30s`
  - 审批记录相对小数据，30秒快速响应

### 组件设计

- **D-27:** `StatusBadge` — 独立组件 + Tailwind CSS className
  - 文件: `frontend/src/components/UserStatusBadge.tsx`
  - 接收 `status: 'pending' | 'approved' | 'rejected'` prop
  - 用 Ant Design Tag + Tailwind 颜色映射
  - pending: `text-yellow-600 bg-yellow-50` / approved: `text-green-600 bg-green-50` / rejected: `text-red-600 bg-red-50`
  - 理由: 独立组件复用，T Tailwind className 避免硬编码颜色

- **D-28:** `RoleAssignmentModal` — 独立 Modal 组件
  - 文件: `frontend/src/components/RoleAssignmentModal.tsx`
  - 接收 props: `user: User`, `roles: Role[]`, `open: boolean`, `onClose: () => void`, `onSuccess: () => void`
  - 内部使用 Ant Design Form + Select
  - Select 默认选中 `user.roleId`（当前角色预选）
  - 理由: 独立组件可在 PendingUsersPage 和 UsersPage 复用，预选当前角色便于确认变更

- **D-29:** `ApprovalHistoryDrawer` — 侧边 Drawer
  - 文件: `frontend/src/components/ApprovalHistoryDrawer.tsx` 或放在 `pages/Operations/` 下
  - 接收 props: `userId: number`, `open: boolean`, `onClose: () => void`
  - 内部调用 `useApprovalHistory(userId)`
  - 展示字段: action（操作类型：admin/approve/reject）+ admin.username + createdAt + reason
  - 空状态: 「暂无审批记录」
  - 理由: Drawer 侧滑不遮挡用户列表，符合审批历史查看场景

### Query Invalidation

- **D-30:** `useAssignRole` mutation 后 invalidation 策略
  - onSuccess 时: `queryClient.invalidateQueries({ queryKey: ['users'] })`
  - 同时: `queryClient.invalidateQueries({ queryKey: ['pending-users'] })`
  - 不 invalidate `['roles']`（角色列表不变）
  - 理由: 精确刷新相关数据，避免不必要请求

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1.4 requirements: USER-STATUS-01, ROLE-ASSIGN-01, ROLE-ASSIGN-02, APPROVAL-HIST-01
- `.planning/ROADMAP.md` §Phase 16 — Phase 16 goal, success criteria
- `.planning/STATE.md` §Accumulated Context — v1.4 decisions, pitfalls to avoid

### Prior Phase Context
- `.planning/phases/11-auth-foundation-data-models/11-CONTEXT.md` — D-01~D-11（用户状态、审批记录）
- `.planning/phases/12-user-management-backend/12-CONTEXT.md` — D-12~D-16（审批端点设计、角色分配）
- `.planning/phases/12.1-user-management-frontend/12.1-CONTEXT.md` — Phase 12.1 前端模式（Table + Modal）
- `.planning/phases/15-backend-api-extension/15-CONTEXT.md` — D-17~D-19（GET /roles, GET /users/:id/approval-records）

### Existing Code (Frontend Patterns)
- `frontend/src/hooks/usePendingUsers.ts` — TanStack Query hooks 模式参考
- `frontend/src/hooks/useAnnouncementsAdmin.ts` — Admin hooks 模式参考
- `frontend/src/pages/Announcements/AnnouncementModal.tsx` — Modal + Form 表单模式参考
- `frontend/src/pages/Operations/PendingUsersPage.tsx` — Table + 操作列模式参考
- `frontend/src/types/index.ts` — User / Role 类型定义
- `frontend/src/api/client.ts` — API client 配置（JWT 拦截器）

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `UserStatusBadge` (new) — 独立组件，可在所有用户表格中复用
- `RoleAssignmentModal` (new) — 独立 Modal，可复用于 PendingUsersPage 和 Phase 17 UsersPage
- `usePendingUsers.ts` — 现有 hooks 模式参考
- `AnnouncementModal.tsx` — Form + Modal 模式参考

### Established Patterns
- TanStack Query: `useQuery` + `useMutation` + `useQueryClient` invalidation
- API response: `{ code, message, data }` 解构
- Ant Design: Table + Modal + Drawer + Tag + Select + Form
- Tailwind CSS: 颜色映射用 className（`text-green-600 bg-green-50`）

### Integration Points
- 新 hooks: `frontend/src/hooks/useUsers.ts`, `frontend/src/hooks/useRoles.ts`, `frontend/src/hooks/useApprovalHistory.ts`
- 新组件: `frontend/src/components/UserStatusBadge.tsx`, `frontend/src/components/RoleAssignmentModal.tsx`
- 组件接收 `user` 对象（含 `roleId` 和 `role` 关联）

### API Endpoints (from Phase 15)
- `GET /api/v1/roles?isActive=true` — 角色列表
- `GET /api/v1/users/:id/approval-records` — 审批历史（含 admin 预加载）
- `POST/PUT /api/v1/users/:id/role` — 角色分配（需确认 Phase 15 实现）

</codebase_context>

<specifics>
## Specific Ideas

- StatusBadge 颜色: pending=`text-yellow-600 bg-yellow-50`, approved=`text-green-600 bg-green-50`, rejected=`text-red-600 bg-red-50`
- RoleAssignmentModal 预选当前角色: `<Select defaultValue={user.roleId}>`
- ApprovalHistoryDrawer 空状态: `<Empty description="暂无审批记录" />`
- useAssignRole mutation 后同时 invalidate `['users']` 和 `['pending-users']`

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 用户列表页面集成 → Phase 17
- 导航菜单配置 → Phase 17
- 状态 Tab 筛选逻辑 → Phase 17

### Reviewed Todos
- `004-用户管理UI改进.md` — score 0.4, deferred to future phase（当前 phase scope 已覆盖该需求）

</deferred>

---

*Phase: 16-frontend-hooks-components*
*Context gathered: 2026-04-29*
