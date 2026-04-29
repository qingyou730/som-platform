# Phase 17: User List Page & Routes - Context

**Gathered:** 2026-04-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 17 delivers: 完整的用户列表页面（含状态 Tab 筛选、分页、角色授权按钮、审批历史入口），替换现有的 PendingUsersPage，同时保留两个导航入口。

**This phase does NOT include:**
- 新增用户管理 API（角色分配 API 已在 Phase 15 实现）
- 角色授权弹窗组件（Phase 16 已完成 RoleAssignmentModal）
- 审批历史抽屉组件（Phase 16 已完成 ApprovalHistoryDrawer）
- UserStatusBadge 组件（Phase 16 已完成）

</domain>

<decisions>
## Implementation Decisions

### Phase 16 已继承决策（直接使用，不重新实现）
- **D-27:** `UserStatusBadge` — 独立组件，pending/approved/rejected 颜色映射
- **D-28:** `RoleAssignmentModal` — 独立 Modal 组件，props: `user`, `roles`, `open`, `onClose`, `onSuccess`
- **D-29:** `ApprovalHistoryDrawer` — Drawer 组件，props: `userId`, `open`, `onClose`
- **D-30:** `useAssignRole` — invalidate `['users']` + `['pending-users']`

### Phase 17 新决策

#### 导航与路由设计
- **D-31:** 导航菜单保留两个入口
  - "用户审批" (`/operations/pending-users`) → PendingUsersPage 内容改为 Redirect 到 `/operations/users`
  - "用户管理" (`/operations/users`) → UsersPage（新页面，含完整用户列表 + Tab）
  - 理由：用户明确要求两个入口都保留，但内部共享 UsersPage 逻辑

- **D-32:** 路由路径：`/operations/users`
  - 理由：简洁，符合 /operations/* 下其他资源路径风格

- **D-33:** PendingUsersPage 改为 Redirect 组件
  - 内容：`<Navigate to="/operations/users" replace />`
  - 理由：保留原菜单路径可用性，同时共享 UsersPage 逻辑

#### 页面默认状态
- **D-34:** 默认 Tab = All（显示全部用户）
  - `status = undefined` → 调用 `/users` API 返回全部用户
  - Tab 选项：All / Pending / Approved / Rejected
  - 理由：管理员需要完整视角，审批工作是 All 的子集

#### 数据模型扩展
- **D-35:** 后端 GET /users 响应扩展 roleId + role 嵌套对象
  - Response: `{ list: [{ ..., roleId: number, role: { id, name, description } }], total, page, pageSize }`
  - 需要 GORM Preload 或 Join 查询 role 关联
  - 理由：RoleAssignmentModal 需要完整的 user.role 对象来显示当前角色和选择新角色
  - 影响范围：后端 UserService.ListUsers 或 UserController.GetUsers

### Folded Todos
- `004-用户管理UI改进.md` (score 0.6) — 折叠入 Phase 17 scope，当前 phase scope 已覆盖该需求

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1.4 requirements: USER-LIST-01, USER-LIST-02, USER-STATUS-01, ROLE-ASSIGN-01, ROLE-ASSIGN-02, APPROVAL-HIST-01, APPROVAL-HIST-02
- `.planning/ROADMAP.md` §Phase 17 — Phase 17 goal, success criteria, UI hint=yes
- `.planning/STATE.md` §Accumulated Context — v1.4 decisions, pitfalls to avoid

### Prior Phase Context
- `.planning/phases/11-auth-foundation-data-models/11-CONTEXT.md` — D-01~D-11（用户状态、审批记录）
- `.planning/phases/12-user-management-backend/12-CONTEXT.md` — D-12~D-16（审批端点设计、角色分配）
- `.planning/phases/12.1-user-management-frontend/12.1-CONTEXT.md` — Phase 12.1 前端模式（Table + Modal）
- `.planning/phases/15-backend-api-extension/15-CONTEXT.md` — D-17~D-19（GET /roles, GET /users/:id/approval-records）
- `.planning/phases/16-frontend-hooks-components/16-CONTEXT.md` — D-20~D-30（hooks 设计、组件 API）

### Existing Code (Frontend Patterns)
- `frontend/src/App.tsx` — 路由定义模式，PendingUsersPage 当前注册在 `/operations/pending-users`
- `frontend/src/layouts/MainLayout.tsx` — 导航菜单结构，operationsMenu.children 中添加/修改菜单项
- `frontend/src/pages/Operations/PendingUsersPage.tsx` — Table + 操作列模式参考，Phase 16 前旧版
- `frontend/src/hooks/useUsers.ts` — User 类型定义需要扩展 roleId + role
- `frontend/src/components/UserStatusBadge.tsx` — Phase 16 完成的状态标签组件
- `frontend/src/components/RoleAssignmentModal.tsx` — Phase 16 完成的角色授权弹窗
- `frontend/src/components/ApprovalHistoryDrawer.tsx` — Phase 16 完成的审批历史抽屉
- `frontend/src/types/index.ts` — User / Role 类型定义参考

### Existing Code (Backend Patterns)
- `services/user_service.go` — ListUsers 方法参考，GORM Preload 模式
- `controllers/user_controller.go` — GetUsers handler，响应结构需要扩展 role 关联
- `models/user.go` — User 模型已有 Role 关联定义

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `UserStatusBadge` — 直接使用，每行用户记录显示彩色状态标签
- `RoleAssignmentModal` — 直接使用，传入 user + roles + open + onClose + onSuccess
- `ApprovalHistoryDrawer` — 直接使用，传入 userId + open + onClose
- `useUsers` — 需要扩展 User 类型（添加 roleId + role）
- `useRoles` — 直接使用，获取角色列表下拉框数据
- `useApprovalHistory` — 直接使用，获取审批历史
- `useAssignRole` — 直接使用，角色分配 mutation

### Established Patterns
- TanStack Query: `useQuery` + `useMutation` + `useQueryClient` invalidation
- API response: `{ code, message, data }` 解构
- Ant Design: Table + Tabs + Modal + Drawer + Tag + Select + Form
- Navigation: operationsMenu.children 数组中添加菜单项
- Redirect: `<Navigate to="/path" replace />`

### Integration Points
- 新页面组件: `frontend/src/pages/Operations/UsersPage.tsx`
- 路由注册: `frontend/src/App.tsx` — 新增 `/operations/users` route
- 导航菜单: `frontend/src/layouts/MainLayout.tsx` — 添加 "用户管理" 菜单项
- 后端 API: `GET /users` 需要 GORM Preload("Role") 返回 role 嵌套对象
- PendingUsersPage: 改为 Redirect 到 `/operations/users`

### 需要新增/修改
- `frontend/src/pages/Operations/UsersPage.tsx`（新建）
- `frontend/src/pages/Operations/PendingUsersPage.tsx`（改为 Redirect 组件）
- `frontend/src/hooks/useUsers.ts`（扩展 User 类型 + API 调用修改）
- `controllers/user_controller.go` 或 `services/user_service.go`（Preload Role）

</codebase_context>

<specifics>
## Specific Ideas

- Tab 组件使用 Ant Design Tabs，Tab.Panel 四项：All / Pending / Approved / Rejected
- 默认选中 All Tab（status=undefined 时 API 返回全部用户）
- PendingUsersPage 改为: `import { Navigate } from 'react-router-dom'; export default function PendingUsersPage() { return <Navigate to="/operations/users" replace />; }`
- User 类型在 useUsers.ts 中扩展: `{ ...existing, roleId: number, role: { id: number, name: string, description: string } }`

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 用户删除功能 → v1.4 以外（Out of Scope）
- 批量角色分配 → v2（BULK-01）
- LDAP 认证 → v2（LDAP-01）
- 邮件通知 → v2（EMAIL-01/02）

### Reviewed Todos (not folded)
- `004-用户管理UI改进.md` — score 0.6, folded into Phase 17 scope

</deferred>

---

*Phase: 17-user-list-page-routes*
*Context gathered: 2026-04-29*
