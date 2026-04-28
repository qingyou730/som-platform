# Phase 12: User Management Backend - Context

**Gathered:** 2026-04-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 12 delivers: 用户注册审批工作流 API（待审批列表、审批/拒绝操作）和管理员角色分配 API。

**This phase includes:**
- USER-01: 用户提交注册申请（username, password, email）→ Status = pending
- USER-02: 管理员查看待审批用户列表（pending 状态，支持分页）
- USER-03: 管理员审批/拒绝注册申请（拒绝时填写原因）
- USER-04: 管理员查看所有用户列表（支持 status 筛选：pending/approved/rejected）
- USER-05: 管理员为用户分配/变更角色（admin/operator/viewer）

**This phase does NOT include:**
- 公告功能（ANNOUNCEMENT-01~03，属于 Phase 13）
- 前端 UI 集成（Phase 13）

</domain>

<decisions>
## Implementation Decisions

### Phase 11 已锁定的决策（继承）
- **D-01:** User 表 Status 字段枚举值：`pending` / `approved` / `rejected`
- **D-02:** 新用户注册后 Status = `pending`，禁止注册即登录
- **D-03:** 拒绝注册必须填写原因
- **D-04:** 被拒绝用户可重新提交注册申请
- **D-05:** 拒绝原因存储在 `user_approval_records` 表（user_id, action, reason, admin_id, created_at）
- **D-10:** 角色变更调用 `e.InvalidateCache()` 缓存失效

### Phase 12 新决策

#### 审批端点设计
- **D-12:** 审批操作采用 REST 风格资源分组端点：
  - `POST /pending-users/:id/approve` — 审批通过
  - `POST /pending-users/:id/reject` — 审批拒绝（需 body 传 reason 字段）
  - 理由：语义清晰，URL 直接表达意图，与 resources 路由模式一致

#### 审批记录行为
- **D-13:** Approve 和 Reject 操作都创建 `user_approval_records` 记录
  - Approve: action = 'approve', reason 可为空
  - Reject: action = 'reject', reason 必须填写（继承 D-03）
  - 理由：保持审计一致性，完整记录所有审批操作

#### 用户列表端点
- **D-14:** 统一用户列表端点 + status 参数过滤：
  - `GET /users?status=pending&page=1&pageSize=20` — 待审批用户列表（USER-02）
  - `GET /users?status=approved` — 已通过用户
  - `GET /users?status=rejected` — 已拒绝用户
  - `GET /users` — 所有用户（无 status 过滤，USER-04）
  - 理由：一个端点支持所有筛选需求，减少路由数量

#### 角色分配
- **D-15:** 修复 bug — `AssignRole` 改用 `AssignRoleWithCacheInvalidation`
  - 现有 `UserController.AssignRole` 调用的是无缓存失效版本
  - Phase 11 明确要求角色变更后缓存立即失效（SESSION-02, D-10）
  - 理由：Phase 11 决策的 bug 修复，不是新需求

#### 注册流程 Bug 修复
- **D-16:** `AuthService.Register` 必须设置 `Status = models.UserStatusPending`
  - 现有代码未设置 Status 字段，导致新用户 Status 为空（MySQL default NULL）
  - Phase 11 要求新用户必须 pending 状态才能登录（D-02）
  - 理由：Phase 11 决策的 bug 修复

### Claude's Discretion
以下区域由 Claude 自行决定实现细节：
- 分页参数命名（page/pageSize vs offset/limit）— 遵循 Phase 11 现有模式
- Reject 请求的 body 结构 — reason 字段名和验证规则
- 错误响应的具体错误码

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1.3 requirements: USER-01~05
- `.planning/ROADMAP.md` §Phase 12 — Phase 12 goal, success criteria, requirements mapping
- `.planning/STATE.md` §Accumulated Context — 已确定的 key decisions（用户状态字段、Refresh Token、httpOnly cookie、Casbin cache invalidation）

### Prior Phase Context
- `.planning/phases/11-auth-foundation-data-models/11-CONTEXT.md` — Phase 11 决策：D-01~D-11（用户状态、审批记录、缓存失效）
- `.planning/phases/02-core-platform-production/02-CONTEXT.md` — Phase 2 established patterns（Gin + GORM + 分层架构）

### Existing Code
- `models/user.go` — User 模型，已有 Status 字段
- `models/user_approval.go` — UserApprovalRecord 模型
- `models/role.go` — Role 模型（admin/operator/viewer）
- `services/user_service.go` — UserService，已有 AssignRoleWithCacheInvalidation 方法
- `services/auth_service.go` — AuthService.Register，bug：未设置 Status = pending
- `controllers/user_controller.go` — UserController，bug：AssignRole 未使用 cache invalidation
- `routes/user.go` — 现有用户路由
- `routes/auth.go` — 已有 /auth/register, /auth/login

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `UserApprovalRecord` model — 直接使用，已包含必要字段
- `AssignRoleWithCacheInvalidation` 方法 — 直接使用，无需修改 service 层
- `UserService.List` — 可扩展支持 status 过滤参数

### Established Patterns
- 统一响应格式：`{code, message, data}` via `pkg/response`
- 分页参数：`page` + `pageSize`（已在 UserController.List 使用）
- GORM 软删除：使用 `DeletedAt` 字段（已有）
- JSON 响应字段命名：camelCase（json tag 已配置）

### Integration Points
- 新路由注册：`routes/router.go` 的 RegisterUserRoutes
- JWT 鉴权：审批端点需要 admin 角色权限（Casbin 策略控制）
- UserService 依赖注入：需要传入 CasbinService 实例

### Bug 修复 Required
1. `services/auth_service.go` Register() — 添加 `user.Status = models.UserStatusPending`
2. `controllers/user_controller.go` AssignRole() — 改用 `AssignRoleWithCacheInvalidation`

</code_context>

<specifics>
## Specific Ideas

- 审批拒绝时 reason 字段在前端显示为用户可见的错误信息
- 分页使用 page + pageSize（与现有 UserController.List 一致）
- 待审批用户列表默认按注册时间倒序（最新优先）

</specifics>

<deferred>
## Deferred Ideas

### Reviewed Todos (not folded)
- 3个待办事项（001-实现注册申请审核流程, 002-管理员分配用户角色权限, 003-登录会话24h）已确认属于 Phase 12 范围，已映射到 USER-01~05

### Scope Creep Redirected
- 公告功能 → Phase 13
- 邮件通知 → v1.4+
- 批量角色分配 → v1.4+

</deferred>

---

*Phase: 12-user-management-backend*
*Context gathered: 2026-04-28*
