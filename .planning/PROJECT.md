# SOM-Platform (Smart Operations Management Platform)

## What This Is

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

## Core Value

作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

---

## Current Milestone: v2.3 (待规划)

**已完成的里程碑:**
- v2.2 前端可拖拽工作流编排器 — SHIPPED 2026-05-15
- v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强 — SHIPPED 2026-05-13

**待规划方向:**
- 审批工作流
- 其他运维工具集成

## Context

- 公司已有Jenkins、Prometheus、Grafana等运维工具，但分散使用
- 部分运维工具没有前端界面，需要集成到平台进行可视化
- 企微已在公司内部广泛使用，审批流程需对接
- 需要支持K8s环境下的服务监控和管理

---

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
| Cursor pagination | K8s API原生支持 | ✅ v1.5 Phase 19 |
| useK8sPaginatedList hook | 统一的分页状态管理 | ✅ v1.5 Phase 21 |
| Optimistic locking | K8s 写操作标准模式 | ✅ v2.1 Phase 27 |
| Redis 缓存 60s TTL | 避免轮询压力 | ✅ v2.1 Phase 28 |
| PromQL 验证 | 防止无效规则保存 | ✅ v2.1 Phase 29 |
| JSON_CONTAINS | MySQL JSON 数组过滤 | ✅ v2.1 Phase 30 |
| @xyflow/react v12 | 拖拽库选择 | ✅ v2.2 Phase 31 |
| Zustand | 画布状态管理 | ✅ v2.2 Phase 31 |
| SSE执行日志 | 实时日志推送 | ✅ v2.2 Phase 33 |

---

## Milestone History

<details>
<summary>v2.2 前端可拖拽工作流编排器 — SHIPPED 2026-05-15</summary>

**Duration:** 2026-05-13 ~ 2026-05-15 (2 days)
**Phases:** 4 (31-34)
**Plans:** 8 (all completed)
**Requirements:** 22/22 satisfied

**Achievement:**
- ReactFlow 画布 + 自定义节点（Shell Script、HTTP Request）
- Zustand 状态管理
- 工作流 CRUD 完整后端 + 前端
- 执行引擎 + SSE 实时日志
- UAT: 10/11 passed, 1 skipped

详见: `.planning/milestones/v2.2-ROADMAP.md`

</details>

<details>
<summary>v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强 — SHIPPED 2026-05-13</summary>

**Duration:** 2026-05-09 ~ 2026-05-13 (5 days)
**Phases:** 4 (27-30)
**Plans:** 13 (all completed)
**Requirements:** 33/33 satisfied

**Achievement:**
- K8s 资源详情页 (Deployment/Service/Pod) + optimistic locking
- 仪表盘真实数据 (在线用户、活跃角色、监控节点、执行统计) + Redis 缓存
- Prometheus 告警规则 CRUD + PromQL 验证 + ConfigMap 同步
- 执行历史多条件过滤 + N+1 修复 + 数据库索引优化

详见: `.planning/milestones/v2.1-ROADMAP.md`

</details>

<details>
<summary>v2.0 全链路错误追踪与结构化日志 — SHIPPED 2026-05-09</summary>

**Duration:** 2026-05-05 ~ 2026-05-09
**Phases:** 4 (23-26)
**Plans:** 10 (all completed)

**Achievement:**
- pkg/logger 统一日志库 + Zap
- pkg/errors 统一错误处理
- React ErrorBoundary + Axios Toast interceptor
- K8s partial failure graceful degradation

详见: `.planning/milestones/v2.0-ROADMAP.md`

</details>

<details>
<summary>v1.5 Kubernetes 菜单栏全面分页 — SHIPPED 2026-05-08</summary>

**Duration:** 2026-05-07 ~ 2026-05-08
**Phases:** 4 (19-22)
**Plans:** 7 (all completed)
**Requirements:** 26/26 satisfied

**Achievement:**
- Backend: PaginatedResponse[T], limit/continue for all K8s lists
- Frontend: useK8sPaginatedList hook for 6 list pages
- UI: Ant Design Table pagination with Chinese showTotal text

详见: `.planning/milestones/v1.5-ROADMAP.md`

</details>

<details>
<summary>v1.4 用户管理 UI 改进 — SHIPPED 2026-05-07</summary>

- 用户列表完整页面 + 角色授权弹窗 + 审批历史抽屉
- Prometheus 配置管理页面 + CRUD API

</details>

<details>
<summary>v1.3 用户管理与注册审批 — SHIPPED 2026-04-29</summary>

- 用户注册审批流程 + 24h JWT + Refresh Token
- 公告系统后端 + 前端

</details>

<details>
<summary>v1.2 K8s 集群管理 — SHIPPED 2026-04-28</summary>

- WorkloadService 统一 K8s 资源操作
- HPA 管理 + SSE 日志流

</details>

<details>
<summary>v1.1 自动化运维触发 — SHIPPED 2026-04-27</summary>

- SSH 凭证管理 + 脚本托管 + 执行引擎
- WebSocket 实时日志

</details>

<details>
<summary>v1.0 MVP — SHIPPED 2026-04-22</summary>

- Auth/JWT/Casbin + 监控告警 + 资产管理 + K8s 部署

</details>

---

### Out of Scope

- 云原生工具的深度功能（已有优秀前端的工具仅做跳转展示）
- 移动端APP（v1版本专注Web端）
- 多租户支持（当前面向单一公司）

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---

*Last updated: 2026-05-18 — v2.2 milestone completed*
