# Phase 11: Auth Foundation & Data Models - Context

**Gathered:** 2026-04-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 11 delivers: User Status 字段机制（pending/approved/rejected）、Refresh Token 完整实现（含 httpOnly cookie + Redis 撤销）、JWT 24小时有效期、Casbin 缓存失效机制。

**This phase does NOT include:**
- 用户注册 API（USER-01，属于 Phase 12）
- 管理员审批 UI/API（USER-02~05，属于 Phase 12）
- 公告功能（ANNOUNCEMENT-01~03，属于 Phase 13）

</domain>

<decisions>
## Implementation Decisions

### User Status & Registration Approval
- **D-01:** User 表增加 `Status` 字段，枚举值：`pending` / `approved` / `rejected`
  - 理由：REQUIREMENTS.md AUTH-01 确定，登录时必须检查 Status == approved 才发放 JWT
- **D-02:** 新用户注册后 Status 直接为 `pending`，禁止注册即登录
- **D-03:** 管理员拒绝注册申请时**必须填写拒绝原因**（不能为空）
  - 理由：用户需要知道被拒原因，避免反复提交
- **D-04:** 被拒绝的用户**可以重新提交注册申请**
  - 理由：新申请覆盖旧的 rejected 记录，操作便捷
- **D-05:** 拒绝原因存储在**独立的审批记录表**（如 `user_approval_records`）
  - 理由：可追溯审批历史，支持审计需求
  - 表结构建议：user_id, action(approve/reject), reason, admin_id, created_at

### Session & Token Strategy
- **D-06:** JWT 访问令牌有效期为 **24 小时**（AUTH-02）
- **D-07:** Refresh Token 机制：
  - Access Token：短期（当前配置），存 memory/localStorage
  - Refresh Token：长期，存入 Redis，关联 userId + device fingerprint
- **D-08:** Refresh Token 存入 **httpOnly cookie**，带 `Secure + SameSite=Strict` 属性（防 XSS，SESSION-01）
- **D-09:** Refresh Token 支持 Redis 撤销，管理员可强制用户下线（SESSION-03）
  - 实现：Redis key = `refresh_token:{userId}:{deviceId}`，删除即撤销

### Casbin Cache Invalidation
- **D-10:** 角色变更时调用 `e.InvalidateCache()` 主动失效（SESSION-02）
  - 实现注意：Casbin Enforcer 实例需要能传递到 RoleService/UserService

### Race Condition Protection
- **D-11:** 多管理员同时审批同一用户时使用数据库**事务**处理
  - 理由：STATE.md Pitfall 27 已标识此风险

### Folded Todos
- 3个匹配todo已确认属于Phase 11范围（将在Phase 12实际实现）：
  - "实现注册申请审核流程" → USER-01~05 (Phase 12)
  - "管理员分配用户角色权限" → USER-05 (Phase 12)
  - "登录会话24h" → AUTH-02 (Phase 11)

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1.3 requirements: AUTH-01~03, SESSION-01~03
- `.planning/ROADMAP.md` §Phase 11 — Phase 11 goal, success criteria, requirements mapping
- `.planning/STATE.md` §Accumulated Context — 已确定的 key decisions（用户状态字段、Refresh Token + Redis、httpOnly cookie、Casbin cache invalidation）

### Prior Phase Context
- `.planning/phases/02-core-platform-production/02-CONTEXT.md` — Phase 2 established patterns（Gin + GORM + 分层架构）
- `.planning/phases/07-data-models-kubeconfig-foundation/07-CONTEXT.md` — Phase 7 established patterns（AES-256-GCM加密、ClusterRegistry模式）

### Existing Code
- `models/user.go` — 现有 User 模型，需要增加 Status 字段
- `middleware/jwt.go` — 现有 JWT 中间件，需要适配 refresh token 机制
- `middleware/casbin.go` — Casbin 中间件，需要暴露 InvalidateCache() 调用
- `config/config.go` — JWTConfig 结构（Timeout/MaxRefresh）

### Models & Services
- `models/credential.go` — Secret 字段处理模式参考（json:"-" 永不暴露）
- `services/credential_svc.go` — 加密/解密服务调用模式

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `models/user.go` — User 模型，可直接扩展 Status 字段
- `middleware/jwt.go` — 现有 JWT 中间件，基于 github.com/appleboy/gin-jwt/v2
- `config/config.go` — JWTConfig 已支持 Timeout/MaxRefresh 配置

### Established Patterns
- AES-256-GCM：环境变量 `AES_KEY` 提供 32 字节密钥
- GORM + MySQL：软删除字段 `DeletedAt gorm.DeletedAt`
- Redis 连接：通过 `config.RedisConfig` 配置

### Integration Points
- User Service：需要在角色变更后调用 Casbin Enforcer.InvalidateCache()
- JWT Middleware：需要新增 /refresh-token endpoint
- 需要新的 Redis key 前缀：`refresh_token:{userId}`

</codebase_context>

<specifics>
## Specific Ideas

- 审批记录表支持查询用户被拒历史
- Refresh Token Redis key 设计：`refresh_token:{userId}:{sessionId}`，方便精确撤销
- Casbin Enforcer 通过依赖注入传递，避免全局变量

</specifics>

<deferred>
## Deferred Ideas

### Reviewed Todos (not folded)
- 3个todo确认属于Phase 11范围，已折叠到上述决策中

### Scope Creep Redirected
- 用户注册API（USER-01）→ Phase 12
- 管理员审批API（USER-02~05）→ Phase 12
- 公告功能（ANNOUNCEMENT-01~03）→ Phase 13
- 邮件通知（EMAIL-01）→ v1.4+

</deferred>

---

*Phase: 11-auth-foundation-data-models*
*Context gathered: 2026-04-28*
