# Phase 15: Backend API Extension - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-29
**Phase:** 15-backend-api-extension
**Areas discussed:** Role list API design, Approval records response, Authorization rules

---

## Role list API design

| Option | Description | Selected |
|--------|-------------|----------|
| Simple list | GET /roles → [{id, name, description}] — no pagination, no filter | |
| Paginated list | GET /roles?page=1&pageSize=20 — more scalable if roles grow | |
| Filtered list | GET /roles?isActive=true — add filter for active/inactive roles | ✓ |

**User's choice:** 带过滤列表
**Notes:** 用户选择了支持 isActive 过滤参数的设计，支持未来角色软删除/停用场景

---

## Approval records response

| Option | Description | Selected |
|--------|-------------|----------|
| Preload admin info | response includes admin: {id, username} — one JOIN query | ✓ |
| Raw fields only | only adminId returned, frontend doesn't display admin name | |
| You decide | let backend decide the best approach | |

**User's choice:** 预加载管理员信息（推荐）
**Notes:** 前端 APPROVAL-HIST-01 需要展示管理员名称，Preload 是最干净的实现方式

---

## Authorization rules

| Option | Description | Selected |
|--------|-------------|----------|
| Self + Admin | Regular users see own records, admins see all | ✓ |
| Admin only | Only admins can view any approval history | |
| All authenticated | Any logged-in user can view any user's history — insecure | |

**User's choice:** 本人+管理员（推荐）
**Notes:** 用户应能查看自己的审批历史，管理员可审计所有记录

---

## Claude's Discretion

- RoleService 命名和结构由 Claude 决定
- Approval records 分页需求由 Claude 判断（小数据集可能不需要）
- 错误响应的具体错误码由 Claude 决定

## Deferred Ideas

None — discussion stayed within phase scope

---

*Phase: 15-backend-api-extension*
*Discussion date: 2026-04-29*
