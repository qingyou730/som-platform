# Phase 12: User Management Backend - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-28
**Phase:** 12-user-management-backend
**Areas discussed:** 审批端点设计, 审批行为, 列表端点, 角色分配

---

## 审批端点设计

| Option | Description | Selected |
|--------|-------------|----------|
| 双端点 | POST /users/:id/approve 和 POST /users/:id/reject — 语义清晰 | |
| 单端点 | POST /users/:id/review + body 传 action — 一个端点处理两种操作 | |
| REST风格 | POST /pending-users/:id/approve 和 POST /pending-users/:id/reject — 按资源分组 | ✓ |

**User's choice:** REST风格
**Notes:** 语义清晰，URL 直接表达意图，与 resources 路由模式一致

---

## 审批行为

| Option | Description | Selected |
|--------|-------------|----------|
| 仅更新状态 | 直接 UPDATE users SET status='approved' — 简单直接 | |
| 创建审批记录 | 同时在 user_approval_records 创建一条 action='approve' 的记录 | ✓ |

**User's choice:** 创建审批记录
**Notes:** 保持审计一致性，完整记录所有审批操作

---

## 列表端点

| Option | Description | Selected |
|--------|-------------|----------|
| 统一端点+参数过滤 | GET /users?status=pending — 一个端点支持所有筛选 | ✓ |
| 独立端点 | GET /pending-users 单独端点查待审批 | |
| 独立端点+参数 | GET /pending-users?page=1 查待审批 + GET /users?status=xxx 查全部 | |

**User's choice:** 统一端点+参数过滤
**Notes:**

---

## 角色分配

| Option | Description | Selected |
|--------|-------------|----------|
| 修复bug | controller 直接调佣 AssignRoleWithCacheInvalidation | ✓ |
| 新端点 | 创建 POST /users/:id/set-role 新端点 | |
| 保持现状 | 使用现有 AssignRole（无缓存失效） | |

**User's choice:** 修复bug
**Notes:** 这是 Phase 11 明确要求的 bug 修复

---

## Deferred Ideas

- 公告功能 → Phase 13
- 邮件通知 → v1.4+
- 批量角色分配 → v1.4+
