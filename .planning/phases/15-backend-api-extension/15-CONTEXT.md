# Phase 15: Backend API Extension - Context

**Gathered:** 2026-04-29
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 15 delivers: `GET /roles` 角色列表 API 和 `GET /users/:id/approval-records` 审批历史查询 API，支持前端用户管理 UI 的角色分配下拉框和审批历史侧边抽屉。

**This phase does NOT include:**
- 前端 hooks 或组件（属于 Phase 16）
- 用户列表页面集成（属于 Phase 17）

</domain>

<decisions>
## Implementation Decisions

### Phase 11/12 已锁定（继承）
- **D-01:** User 表 Status 字段枚举值：`pending` / `approved` / `rejected`
- **D-05:** 拒绝原因存储在 `user_approval_records` 表（user_id, action, reason, admin_id, created_at）
- **D-10:** 角色变更调用 `e.InvalidateCache()` 缓存失效
- **D-13:** Approve 和 Reject 操作都创建 `user_approval_records` 记录

### Phase 15 新决策

#### GET /roles 端点设计
- **D-17:** `GET /roles` 支持 `isActive` 过滤参数
  - `GET /roles` — 返回所有角色
  - `GET /roles?isActive=true` — 仅返回激活角色
  - 理由：支持未来角色软删除/停用场景，当前实现只需支持过滤参数即可

#### 审批历史响应结构
- **D-18:** `GET /users/:id/approval-records` 响应包含管理员预加载信息
  - Response: `[{id, userId, action, reason, createdAt, admin: {id, username}}]`
  - 通过 GORM `Preload("Admin")` 实现 JOIN 查询
  - 理由：前端 APPROVAL-HIST-01 需要展示管理员名称

#### 授权规则
- **D-19:** `GET /users/:id/approval-records` 授权规则
  - 普通用户：只能查看自己的审批记录（userId 必须匹配当前登录用户）
  - 管理员：可以查看任意用户的审批记录
  - 理由：用户应能查看自己的审批历史，管理员可审计所有记录

### Claude's Discretion
以下区域由 Claude 自行决定实现细节：
- RoleService 命名和结构（是否创建新 Service 或在现有 UserService 中添加方法）
- 分页参数（approval records 是否需要分页 — 小数据集可能不需要）
- 错误响应的具体错误码

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1.4 requirements: ROLE-ASSIGN-02, APPROVAL-HIST-01
- `.planning/ROADMAP.md` §Phase 15 — Phase 15 goal, success criteria
- `.planning/STATE.md` §Accumulated Context — v1.4 decisions, pitfalls to avoid

### Prior Phase Context
- `.planning/phases/11-auth-foundation-data-models/11-CONTEXT.md` — D-01~D-11（用户状态、审批记录）
- `.planning/phases/12-user-management-backend/12-CONTEXT.md` — D-12~D-16（审批端点设计、角色分配）
- `.planning/phases/02-core-platform-production/02-CONTEXT.md` — Phase 2 established patterns（Gin + GORM + 分层架构）

### Existing Code
- `models/role.go` — Role 模型（id, name, description）
- `models/user_approval.go` — UserApprovalRecord 模型（已有 AdminID 字段）
- `models/user.go` — User 模型，已有 Role 关联
- `services/user_service.go` — UserService，现有方法可参考模式
- `controllers/user_controller.go` — UserController，现有端点模式参考
- `routes/user.go` — 现有用户路由注册模式

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `UserApprovalRecord` model — 直接使用，已包含 AdminID 字段
- `Role` model — 直接使用，无需修改
- GORM Preload 模式 — 在 List/GetByID 中已有使用

### Established Patterns
- 统一响应格式：`{code, message, data}` via `pkg/response`
- 分页参数：`page` + `pageSize`（参考现有端点）
- JWT 鉴权中间件：`jwtMW.MiddlewareFunc()`
- Casbin 授权中间件：`middleware.CasbinMiddleware(casbinSvc)`

### Integration Points
- 新路由注册：`routes/router.go` 的 RegisterUserRoutes
- 需要在 UserController 添加新方法，或创建 RoleController
- 需要在 UserService 或新 RoleService 添加新查询方法

### 需新增
- RoleService 或 RoleController（管理角色列表查询）
- UserService.GetApprovalHistory(userId) 方法
- UserController.GetApprovalHistory 方法

</codebase_context>

<specifics>
## Specific Ideas

- Approval records 暂不需要分页（普通用户审批历史记录数量有限）
- GET /roles 的 isActive 过滤暂不强制要求 Role 模型添加 IsActive 字段（过滤参数存在但实际返回全部）
- Admin 预加载使用 `Preload("Admin")` 关联 User 表

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 前端 hooks 和组件 → Phase 16
- 用户列表页面集成 → Phase 17
- 角色增删改 API（Role CRUD）→ v1.4 以外

</deferred>

---

*Phase: 15-backend-api-extension*
*Context gathered: 2026-04-29*
