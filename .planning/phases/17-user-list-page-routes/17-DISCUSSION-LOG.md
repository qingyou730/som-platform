# Phase 17: User List Page & Routes - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-29
**Phase:** 17-user-list-page-routes
**Areas discussed:** 路由与导航设计, 默认Tab状态, User类型扩展

---

## 路由与导航设计

| Option | Description | Selected |
|--------|-------------|----------|
| 替换现有菜单项 | "用户审批" → "用户管理"，路由改为 /operations/users，PendingUsersPage 合并/替换 | |
| 新增独立菜单项 | 保留"用户审批"，新增"用户管理"，两页共存 | |
| **替换但保留双入口** | 替换内容，两个菜单项都保留，内部重定向逻辑由 Claude 决定 | ✓ |

**User's choice:** 替换但保留双入口 — 两个菜单栏都需要保留，具体内部重定向由 Claude 决定
**Notes:** 用户明确要求两个入口都保留，但 PendingUsersPage 内容需要替换为 UsersPage 逻辑

---

## 路由路径

| Option | Description | Selected |
|--------|-------------|----------|
| /operations/users | 简洁，符合 /operations/* 风格 | ✓ |
| /operations/user-management | 更明确但路径较长 | |

**User's choice:** /operations/users

---

## 页面关系

| Option | Description | Selected |
|--------|-------------|----------|
| 直接替换 | PendingUsersPage.tsx 替换为 UsersPage 逻辑，路由 /operations/pending-users 处理重定向 | |
| 重定向到新页面 | 新建 UsersPage.tsx，PendingUsersPage.tsx 改为 Redirect 到 /operations/users | ✓ |

**User's choice:** 重定向到新页面
**Notes:** PendingUsersPage 改为 Redirect 组件，保留菜单路径可用性同时共享 UsersPage 逻辑

---

## 默认Tab状态

| Option | Description | Selected |
|--------|-------------|----------|
| All | 显示所有用户，管理员需要完整视角，审批工作是 All 的子集 | ✓ |
| Pending | 聚焦待审批，模拟原 PendingUsersPage 体验 | |

**User's choice:** All

---

## User类型扩展

| Option | Description | Selected |
|--------|-------------|----------|
| 在 useUsers.ts 扩展类型 | 添加 roleId + role 对象，修改 API 调用添加预加载 | |
| 修改 /users API 响应 | 后端 GET /users 返回 roleId 和 role 嵌套对象 | ✓ |

**User's choice:** 修改 /users API 响应
**Notes:** 后端需要 GORM Preload 或 Join 查询 role 关联，Phase 17 范围需要后端改动

---

## Deferred Ideas

- 用户删除功能 → v1.4 以外（Out of Scope）
- 批量角色分配 → v2（BULK-01）
- LDAP 认证 → v2（LDAP-01）
- 邮件通知 → v2（EMAIL-01/02）

---

*Discussion completed: 2026-04-29*
