# SOM-Platform (Smart Operations Management Platform)

## What This Is

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

## Core Value

作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

---

## Current Milestone: v1.3 用户管理与注册审批

**Goal:** 实现用户注册审批流程、延长会话时长、完善管理员后台

**Target features:**
- 注册审批：新用户注册→待审批状态→管理员审核→通过后方可登录
- 站内消息：系统公告发布与展示，支持 admin/管理员操作
- 会话延长：JWT 会话有效期延长至 24 小时
- 角色分配后台：管理员可查看用户列表、分配/变更用户角色

### Active (Next Milestone)

- [x] v1.3 用户管理与注册审批 — Phase 13 complete (2026-04-28)
  - Phase 11: auth-foundation-data-models — UserStatus/Approval/RefreshToken/Casbin cache invalidation ✅
  - Phase 12: user-management-backend — user listing, role assignment ✅
  - Phase 13: announcement-frontend-integration — announcement banner, admin CRUD, sidebar menu ✅

### Out of Scope

- 云原生工具的深度功能（已有优秀前端的工具仅做跳转展示）
- 移动端APP（v1版本专注Web端）
- 多租户支持（当前面向单一公司）

## Context

- 公司已有Jenkins、Prometheus、Grafana等运维工具，但分散使用
- 部分运维工具没有前端界面，需要集成到平台进行可视化
- 企微已在公司内部广泛使用，审批流程需对接
- 需要支持K8s环境下的服务监控和管理

## Tech Stack

- **Backend**: Go 1.24+ / Gin v1.10.x / GORM v2 / client-go
- **Frontend**: React 19 / TypeScript 5 / Vite 6 / TailwindCSS v4 / Ant Design v5
- **Database**: MySQL 8.0
- **Cache**: Redis (按需)
- **Deployment**: Kubernetes (Helm)
- **K8s SDK**: client-go (官方 Go K8s 客户端)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Go+Gin作为后端 | 高性能、适合微服务和API开发 | ✅ v1.0 验证 |
| React+TailwindCSS前端 | 组件化开发，阿里云风格 | ✅ v1.0 验证 |
| MySQL存储 | 成熟稳定，适合结构化数据 | ✅ v1.0 验证 |
| 本地认证优先 | 快速上线，预留LDAP接口 | ✅ v1.0 实现 |
| 监控优先集成 | 运维核心需求，验证集成模式 | ✅ v1.0 验证 |
| K8s部署 | 必须支持Kubernetes部署 | ✅ v1.0 Helm Chart |
| JWT + Casbin | Gin生态标准方案 | ✅ v1.0 验证 |
| 有前端工具仅做跳转 | 避免重复实现已有优秀前端 | ✅ v1.0 采用 |
| client-go Typed Client | 标准资源操作 | ✅ v1.2 Phase 7-8 |
| SSE日志流 | Server-Sent Events单向推送 | ✅ v1.2 Phase 8 |
| 统一 WorkloadService | 所有K8s资源在一个Service中 | ✅ v1.2 Phase 8 |

## Tech Debt (v1.1)

- Circuit breaker 存在但未集成到API路由
- Grafana URL 硬编码，应动态获取
- SSE token 使用 query parameter（生产环境建议 cookie）

---

### v1.1 自动化运维触发 (Planning)

**Goal:** 提供脚本托管和远程执行能力，支持 SSH 主机管理和实时日志回显

**Target features:**
- SSH 凭证管理（密码/密钥加密存储）
- SSH 主机管理（关联凭证，支持连接测试）
- 脚本管理（上传到数据库，支持多解释器）
- 执行引擎（异步执行，WebSocket 实时日志）
- 权限控制（仅管理员可执行）

**Key decisions:**
- 执行方式：SSH 直接执行（Agent 模式 v2 考虑）
- 脚本存储：数据库
- 实时回显：WebSocket
- 执行模式：并行/逐台可选

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---

### v1.1 自动化运维触发 Milestone Completed (2026-04-27)

**Milestone:** v1.1 自动化运维触发 — SHIPPED
**Duration:** 2026-04-23 ~ 2026-04-27
**Phases:** 4 (Data Models, Service Layer, Execution Engine, Frontend Integration)
**Plans:** 10 (all completed)
**Requirements:** 21 total, 21 satisfied

**Milestone Review:**
1. ✅ All sections reviewed — What This Is, Core Value, Tech Stack all still valid
2. ✅ Core Value confirmed — 自动化运维触发能力已完整交付
3. ✅ Out of Scope reasons still valid — LDAP、多租户等继续排除
4. ✅ Context updated — v1.1 验证了完整的前后端集成模式

**v1.1 Achievement Summary:**
- SSH凭证：AES-256-GCM加密，密码/私钥类型 *(Phase 3)*
- SSH主机：关联凭证，连接测试 *(Phase 3-4)*
- 脚本托管：bash/sh/python3解释器，数据库存储 *(Phase 3-4)*
- 执行引擎：异步执行，串行/并行模式，信号量并发控制 *(Phase 5)*
- WebSocket实时日志：coder/websocket + Redis pub/sub *(Phase 5)*
- 前端UI：凭证/主机/脚本/执行管理完整页面 *(Phase 6)*

**Deferred to v1.2:**
- LDAP 认证实现
- 多租户支持
- Circuit breaker 集成到 API 路由
- Grafana 动态 URL

### v1.2 K8s 集群管理 Phase 08 — Workload Service Layer Completed (2026-04-27)

**Phase:** 08 — Workload Service Layer
**Duration:** ~3 min
**Plans:** 2/2 (08-01 WorkloadService, 08-02 WorkloadController)
**Requirements:** 13 (OVERVIEW-01~03, WORKLOAD-01~07, LOGS-01~03) — All verified

**Phase 08 Achievement Summary:**
- WorkloadService: 统一 K8s 资源读写操作 (Pods/Deployments/Services/ConfigMaps/Secrets/Nodes/Namespaces)
- WorkloadController: HTTP handlers for all workload endpoints
- SSE log streaming: Pod container logs with sinceSeconds/sinceTime/tailLines
- Cursor pagination: limit + continue token for large result sets
- Field + Label selectors: both filtering mechanisms supported

**v1.2 Progress:**
- [x] Phase 07: Data Models + Kubeconfig Foundation
- [x] Phase 08: Workload Service Layer
- [ ] Phase 09: HPA Management
- [ ] Phase 10: Frontend Integration

---

### v1.0 MVP Milestone Completed (2026-04-22)

**Milestone:** v1.0 MVP — SHIPPED
**Duration:** 2026-04-21 ~ 2026-04-22
**Phases:** 2 (Foundation & Auth, Core Platform & Production)
**Plans:** 12 (all completed)
**Requirements:** 26 total, 24 satisfied, 2 partial (by design)

**Milestone Review:**
1. ✅ All sections reviewed — What This Is, Core Value, Tech Stack all still valid
2. ✅ Core Value confirmed — 统一入口价值在 v1.0 验证中得到了体现
3. ✅ Out of Scope reasons still valid — 移动端、多租户等继续排除
4. ✅ Context updated — v1.0 验证了集成模式，为后续功能奠定基础

**v1.0 Achievement Summary:**
- 认证授权：JWT + Casbin RBAC ✅
- 监控告警：Prometheus + Alertmanager + SSE ✅
- 资产管理：服务器/服务/标签 CRUD ✅
- K8s部署：Helm Chart + 健康检查 + HPA ✅

**Deferred to v1.1:**
- Grafana 动态 URL（按环境）
- Circuit breaker 集成到 API 路由
- LDAP 认证实现（v2）

---
*Last updated: 2026-04-28 — v1.3 用户管理与注册审批 Phase 13 complete (announcement-frontend-integration)*
