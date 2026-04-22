# SOM-Platform (Smart Operations Management Platform)

## What This Is

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

## Core Value

作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

## Requirements

### Validated

- [x] 统一监控看板：集成Prometheus监控数据展示，支持Grafana跳转 *(Phase 2)*
- [x] 告警集成：展示和管理来自各系统的告警信息 *(Phase 2)*
- [x] 资产管理：基础的服务器和服务资产管理 *(Phase 2)*

### Active

- [ ] CI/CD可视化：集成Jenkins构建流程，实时展示构建进度和状态
- [ ] 自动化运维触发：提供标准化运维任务的一键触发能力
- [ ] 审批工作流集成：对接企微审批流程，支持运维变更审批
- [ ] 用户认证授权：本地账号密码认证，预留LDAP集成接口 *(Phase 1)*
- [ ] 权限管理：基于角色的权限控制(RBAC)，支持不同运维操作的权限分配

### Out of Scope

- 云原生工具的深度功能（已有优秀前端的工具仅做跳转展示，不重复实现）
- 移动端APP（v1版本专注Web端）
- 多租户支持（当前面向单一公司）

## Context

- 公司已有Jenkins、Prometheus、Grafana等运维工具，但分散使用
- 部分运维工具没有前端界面，需要集成到平台进行可视化
- 企微已在公司内部广泛使用，审批流程需对接
- 需要支持K8s环境下的服务监控和管理
- 未来可能需要对接LDAP等企业级认证系统

## Constraints

- **Tech Stack**: Go 1.24+ / Gin后端, React前端, MySQL 8.0存储, Redis缓存(按需)
- **Architecture**: MVC模式，路由在routes/，数据库操作通过models层
- **Deployment**: 必须支持Kubernetes部署
- **Auth**: v1本地认证，预留LDAP接口
- **UI**: 类阿里云控制台风格，使用TailwindCSS
- **Performance**: 需支持50-200人并发使用

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Go+Gin作为后端 | 高性能、适合微服务和API开发 | — Pending |
| React前端 | 组件化开发，生态丰富 | — Pending |
| MySQL存储 | 成熟稳定，适合结构化数据 | — Pending |
| 本地认证优先 | 快速上线，预留LDAP接口 | — Pending |
| 监控优先集成 | 基础设施监控是运维核心需求 | ✓ 已在 Phase 2 实现 |
| K8s部署 | 必须支持Kubernetes部署 | ✓ 已在 Phase 2 实现 Helm Chart |
| 跳转+集成策略 | 有前端的工具仅做跳转，无前端的做深度集成 | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd:transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-04-22 after Phase 2 completion*