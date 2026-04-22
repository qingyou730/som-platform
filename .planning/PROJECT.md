# SOM-Platform (Smart Operations Management Platform)

## What This Is

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

## Core Value

作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

---

## Current State

**Milestone:** v1.0 MVP ✅ SHIPPED 2026-04-22

### What Was Built

- **认证授权**: JWT + Casbin RBAC，用户注册/登录/登出，角色权限控制
- **监控告警**: Prometheus指标展示，Alertmanager告警管理，SSE实时推送
- **资产管理**: 服务器/服务/标签完整CRUD操作
- **K8s部署**: Helm Chart完整配置，健康检查，HPA自动扩缩

### Validated Requirements (v1.0)

- [x] 统一监控看板：集成Prometheus监控数据展示 *(Phase 2)*
- [x] 告警集成：展示和管理来自Alertmanager的告警信息 *(Phase 2)*
- [x] 资产管理：基础的服务器和服务资产管理 *(Phase 2)*
- [x] 用户认证授权：本地账号密码认证 *(Phase 1)*
- [x] 权限管理：基于角色的权限控制(RBAC) *(Phase 1)*
- [x] 审计日志：所有写操作记录 *(Phase 1)*
- [x] K8s部署：Helm Chart生产就绪 *(Phase 2)*
- [x] 统一响应格式：{code, message, data} *(Phase 1)*

### Active (Next Milestone)

- [ ] Grafana动态URL：按环境获取Grafana地址
- [ ] CI/CD可视化：集成Jenkins构建流程
- [ ] 自动化运维触发：运维任务一键触发
- [ ] 审批工作流集成：对接企微审批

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

- **Backend**: Go 1.24+ / Gin v1.10.x / GORM v2
- **Frontend**: React 19 / TypeScript 5 / Vite 6 / TailwindCSS v4 / Ant Design v5
- **Database**: MySQL 8.0
- **Cache**: Redis (按需)
- **Deployment**: Kubernetes (Helm)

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

## Tech Debt (v1.1)

- Circuit breaker 存在但未集成到API路由
- Grafana URL 硬编码，应动态获取
- SSE token 使用 query parameter（生产环境建议 cookie）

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
*Last updated: 2026-04-22 after v1.0 milestone completion*
