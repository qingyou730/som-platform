# Requirements: v1.3 用户管理与注册审批

**Milestone:** v1.3 用户管理与注册审批
**Version:** 1.3
**Status:** Defined
**Created:** 2026-04-28

---

## AUTH — 认证与会话

- [x] **AUTH-01**: 用户注册后状态为 `pending`，登录时检查 `Status == approved` 才发放 JWT（禁止注册即登录）
- [x] **AUTH-02**: JWT 访问令牌有效期延长至 24 小时
- [x] **AUTH-03**: 实现 Refresh Token 机制（短期 access token + httpOnly cookie 存储 refresh token + Redis 存储支持撤销）

---

## USER — 用户管理

- [x] **USER-01**: 用户可以提交注册申请（用户名、密码、邮箱）
- [x] **USER-02**: 管理员可以查看待审批用户列表（pending 状态，支持分页）
- [x] **USER-03**: 管理员可以审批（通过/拒绝）注册申请，拒绝时可填写原因
- [x] **USER-04**: 管理员可以查看所有已注册用户列表（含状态筛选：pending/approved/rejected）
- [x] **USER-05**: 管理员可以为用户分配/变更角色（admin/operator/viewer）

---

## ANNOUNCEMENT — 站内公告

- [x] **ANNOUNCEMENT-01**: 管理员可以创建系统公告（标题、内容、优先级：normal/high/urgent）
- [x] **ANNOUNCEMENT-02**: 管理员可以查看、编辑、删除已发布的公告
- [x] **ANNOUNCEMENT-03**: 所有登录用户可以在 dashboard 看到公告横幅（按优先级排序）

---

## SESSION — 会话安全

- [x] **SESSION-01**: Refresh Token 存入 httpOnly cookie（防 XSS），带 Secure + SameSite 属性
- [x] **SESSION-02**: Casbin 策略缓存在角色变更时调用 `e.InvalidateCache()` 主动失效
- [x] **SESSION-03**: Refresh Token 支持 Redis 撤销，管理员可强制用户下线

---

## Future Requirements (Deferred to v1.4+)

| Requirement | Description |
|-------------|-------------|
| EMAIL-01 | 审批通过/拒绝后发送邮件通知 |
| AUDIT-01 | 完整用户操作审计日志（合规需求）|
| LDAP-01 | LDAP 认证集成（审批流程可绕过）|
| BULK-01 | 批量角色分配 |

---

## Out of Scope

| 特性 | 原因 |
|------|------|
| 自助密码重置 | v1.4+ 考虑 |
| 多租户隔离 | v2 中考虑 |
| OAuth/SSO | 企业需求，未来扩展 |
| 邮件通知 | 当前无邮件基础设施，v1.4+ 考虑 |

---

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 11 | Complete |
| AUTH-02 | Phase 11 | Complete |
| AUTH-03 | Phase 11 | Complete |
| USER-01 | Phase 12 | Complete |
| USER-02 | Phase 12 | Complete |
| USER-03 | Phase 12 | Complete |
| USER-04 | Phase 12 | Complete |
| USER-05 | Phase 12 | Complete |
| ANNOUNCEMENT-01 | Phase 13 | Complete |
| ANNOUNCEMENT-02 | Phase 13 | Complete |
| ANNOUNCEMENT-03 | Phase 13 | Complete |
| SESSION-01 | Phase 11 | Complete |
| SESSION-02 | Phase 11 | Complete |
| SESSION-03 | Phase 11 | Complete |

---

*Generated: 2026-04-28*
*v1.3 用户管理与注册审批 milestone*
