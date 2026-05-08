# SOM-Platform (Smart Operations Management Platform)

## What This Is

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

## Core Value

作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

---

## Current State

**v1.5 Kubernetes 菜单栏全面分页 — Phases 19-22 COMPLETE**

为所有 K8s 列表页面添加统一的后端游标分页 + Ant Design Table 分页控件。

**Phase 19: Backend Pagination Infrastructure — SHIPPED 2026-05-07**
- PaginatedResponse[T] generic type in services/workload_types.go
- ListDeployments/Services/ConfigMaps/Secrets pagination (limit + continue token)
- ListHPAs pagination (limit + continue token)

**Phase 20: Controller Updates — SHIPPED 2026-05-07**
- All 5 controllers (Deployments, Services, ConfigMaps, Secrets, HPAs) parse `limit` and `continue` query params
- Controllers pass pagination params to service layer following ListPods pattern

**Phase 21: Frontend Pagination Hooks + PodListPage — SHIPPED 2026-05-07**
- useK8sPaginatedList<T> generic hook managing continue token internally
- PodListPage upgraded from "加载更多" button to Ant Design Table pagination
- showTotal text: "当前显示 N-M 条，还有 R 条可加载"
- Hook reusable for Phase 22 (Deployment/Service/ConfigMap/Secret/HPA pages)

**Phase 22: Remaining Page Components — SHIPPED 2026-05-08**
- kubernetes.ts API client: ListResponse<T> interface + all 5 methods support pagination options
- DeploymentListPage: useK8sPaginatedList + showTotal Chinese text
- ServiceListPage: useK8sPaginatedList + showTotal Chinese text
- ConfigMapListPage: useK8sPaginatedList + showTotal Chinese text
- SecretListPage: useK8sPaginatedList + showTotal Chinese text
- HPAListPage: useK8sPaginatedList + showTotal Chinese text

## Current Milestone: v1.5 Kubernetes 菜单栏全面分页

**Goal:** 为所有 K8s 列表页面添加统一的后端游标分页 + Ant Design Table 分页控件

**Target features:**
- Deployment 列表分页（后端 + 前端） ✅
- Service 列表分页（后端 + 前端） ✅
- ConfigMap 列表分页（后端 + 前端） ✅
- Secret 列表分页（后端 + 前端） ✅
- HPA 列表分页（后端 + 前端） ✅
- Pod 列表分页升级（加载更多 → 标准分页控件） ✅

**Phase 15: Backend API Extension — SHIPPED 2026-04-29**
- GET /roles 角色列表 API（支持 isActive 过滤）
- GET /users/:id/approval-records 审批历史查询 API（带管理员预加载和授权控制）

**Phase 16: Frontend Hooks & Components — SHIPPED 2026-04-29**
- useRoles: 角色查询 hook，staleTime=Infinity
- useApprovalHistory: 审批历史查询 hook，staleTime=30s
- useUsers: 用户列表查询 hook，staleTime=1min
- useAssignRole: 角色分配 mutation，invalidate ['users', 'pending-users']
- UserStatusBadge: 状态标签组件（黄/绿/红）
- RoleAssignmentModal: 角色授权弹窗（Form+Select）
- ApprovalHistoryDrawer: 审批历史抽屉（Timeline+Empty）

**Target features:**
- 用户列表菜单栏展示所有用户（而非仅待审批）
- 每个用户有"授权角色"按钮，点击打开角色授权弹窗
- 审批通过/拒绝后保留记录，仅状态变更
- 显示状态标签（approved=绿色，rejected=红色，pending=黄色）
- 显示审批时间、审批人信息

See: `.planning/milestones/v1.3-ROADMAP.md` (archived roadmap)

<details>
<summary>v1.2 K8s 集群管理 — SHIPPED 2026-04-28</summary>

- v1.2 achievement: K8s cluster management with WorkloadService, HPA management, SSE log streaming
- 详见 `.planning/milestones/v1.2-ROADMAP.md`

</details>

<details>
<summary>v1.1 自动化运维触发 — SHIPPED 2026-04-27</summary>

- v1.1 achievement: SSH credential management, script hosting, execution engine with WebSocket real-time logs
- 详见 `.planning/milestones/v1.1-ROADMAP.md`

</details>

<details>
<summary>v1.0 MVP — SHIPPED 2026-04-22</summary>

- v1.0 achievement: Auth/JWT/Casbin, monitoring/alerts, asset management, K8s deployment
- 详见 `.planning/milestones/v1.0-ROADMAP.md`

</details>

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

## Tech Debt

**v1.3:**
- Announcement admin routes missing from Casbin policies (inline middleware only)
- useAnnouncementsAdmin.ts unused import (TS6133, minor)

**v1.1:**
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

### v1.3 用户管理与注册审批 Milestone Completed (2026-04-28)

**Milestone:** v1.3 用户管理与注册审批 — SHIPPED
**Duration:** 2026-04-28
**Phases:** 3 (Auth Foundation, User Management Backend, Announcement Frontend)
**Plans:** 11 (all completed)
**Requirements:** 14 total, 14 satisfied

**Milestone Review:**
1. ✅ All sections reviewed — What This Is, Core Value, Tech Stack all still valid
2. ✅ Core Value confirmed — 用户注册审批流程和公告系统完善了平台治理能力
3. ✅ Out of Scope reasons still valid — LDAP、邮件通知等继续排除
4. ✅ Context updated — v1.3 验证了完整的前后端分离模式

**v1.3 Achievement Summary:**
- 用户注册审批：Status=pending/approved/rejected，管理员审批后用户方可登录 *(Phase 11)*
- 24h JWT + Refresh Token：httpOnly cookie，Redis撤销支持，角色变更Casbin缓存失效 *(Phase 11)*
- 用户管理API：ListPendingUsers/ApproveUser/RejectUser，AssignRoleWithCacheInvalidation *(Phase 12)*
- 用户审批前端：PendingUsersPage + usePendingUsers hook，Table+Modal审批/拒绝 *(Phase 12.1)*
- 公告系统后端：Announcement + UserAnnouncementRead models，AnnouncementService CRUD *(Phase 13)*
- 公告前端：AnnouncementBanner（优先级颜色+urgent弹窗），管理页面（列表+弹窗编辑）*(Phase 13)*

**Deferred to v1.4:**
- EMAIL-01: 审批通过/拒绝后发送邮件通知
- AUDIT-01: 完整用户操作审计日志
- LDAP-01: LDAP 认证集成
- BULK-01: 批量角色分配

---

### v1.4 用户管理 UI 改进 (Milestone Completed)

**Goal:** 完善用户管理界面，增加角色授权功能和审批历史保留

**Phase 15: Backend API Extension — SHIPPED**
- GET /roles 角色列表 API（支持 isActive 过滤）
- GET /users/:id/approval-records 审批历史查询 API（带管理员预加载和授权控制）

**Phase 16: Frontend Hooks & Components — SHIPPED**
- useRoles: 角色查询 hook，staleTime=Infinity
- useApprovalHistory: 审批历史查询 hook，staleTime=30s
- useUsers: 用户列表查询 hook，staleTime=1min
- useAssignRole: 角色分配 mutation，invalidate ['users', 'pending-users']
- UserStatusBadge: 状态标签组件（黄/绿/红）
- RoleAssignmentModal: 角色授权弹窗（Form+Select）
- ApprovalHistoryDrawer: 审批历史抽屉（Timeline+Empty）

**Phase 17: User List Page & Routes — SHIPPED**
- UsersPage: 完整用户列表页面，Tabs 筛选 (全部/待审批/已通过/已拒绝)，Table 分页，UserStatusBadge 状态标签
- RoleAssignmentModal: 授权角色弹窗集成，点击"授权角色"按钮打开
- ApprovalHistoryDrawer: 审批历史抽屉集成，点击"审批历史"按钮打开
- PendingUsersPage: 重定向到 /operations/users
- 路由注册: /operations/users → UsersPage
- 导航菜单: "用户管理" (/operations/users) + "用户审批" (/operations/pending-users)

**Phase 18: Prometheus Config — SHIPPED 2026-05-06**
- PrometheusConfig model (GORM) with Environment unique constraint
- CRUD API at /api/v1/monitoring/configs (List, Get, Create, Update, Delete)
- PrometheusConfigService with GetByEnv for multi-environment support
- MonitoringController integrated with database config
- prometheusConfig.ts API client + usePrometheusConfig.ts hooks
- PrometheusConfigModal for add/edit with form validation
- PrometheusConfigPage at /monitoring/configs
- "配置 Prometheus" button in monitoring dashboard header

**Key decisions:**
- 用户列表从 PendingUsersPage 扩展为完整用户列表
- UserApprovalRecord 记录保留，状态字段变更
- 角色授权通过弹窗选择角色

---
*Last updated: 2026-05-08 after Phase 22 (remaining page components) completed*
