# Roadmap: SOM-Platform

## Milestones

- ✅ **v1.0 MVP** — SHIPPED 2026-04-22
- ✅ **v1.1 自动化运维触发** — SHIPPED 2026-04-27
- ✅ **v1.2 K8s 集群管理** — SHIPPED 2026-04-28
- ✅ **v1.3 用户管理与注册审批** — SHIPPED 2026-04-29
- ✅ **v1.4 用户管理 UI 改进** — SHIPPED 2026-05-07
- ✅ **v1.5 Kubernetes 菜单栏全面分页** — SHIPPED 2026-05-08
- ✅ **v2.0 全链路错误追踪与结构化日志** — SHIPPED 2026-05-09
- ✅ **v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强** — SHIPPED 2026-05-13
- 🚧 **v2.2 前端可拖拽工作流编排器** — IN PROGRESS

## Phases

<details>
<summary>🚧 v2.2 前端可拖拽工作流编排器 (Phases 31-34) — IN PROGRESS</summary>

- [ ] Phase 31: 工作流画布与节点
  - [x] 31-01-PLAN.md — Foundation: @xyflow/react, types, store, custom nodes, 3-panel layout
- [ ] Phase 32: 工作流 CRUD
  - [x] 32-01-PLAN.md — Backend: models, service, controller
  - [x] 32-02-PLAN.md — Backend: routes registration, AutoMigrate
  - [x] 32-03-PLAN.md — Frontend: API client, hooks, store update
  - [x] 32-04-PLAN.md — Frontend: WorkflowList, WorkflowEditor pages, routing
- [ ] Phase 33: 工作流执行与日志
  - [x] 33-01-PLAN.md — Backend: models, service, controller, routes
  - [x] 33-02-PLAN.md — Frontend: API, hooks, execution status page
- [x] Phase 34: 技术实现（选型、数据模型、状态）
  - [x] 34-01-PLAN.md — Tech verification: TypeScript fix, menu migration, build verification

</details>

<details>
<summary>✅ v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强 (Phases 27-30) — SHIPPED 2026-05-13</summary>

- [x] Phase 27: K8s 详情页与操作 (5/5 plans) — completed 2026-05-11
- [x] Phase 28: 仪表盘增强 (2/2 plans) — completed 2026-05-11
- [x] Phase 29: Prometheus 告警规则 (4/4 plans) — completed 2026-05-12
- [x] Phase 30: 执行历史增强 (2/2 plans) — completed 2026-05-13

</details>

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 31. 工作流画布与节点 | 1/1 | Complete | 2026-05-13 |
| 32. 工作流 CRUD | 3/4 | In Progress|  |
| 33. 工作流执行与日志 | 2/2 | Complete   | 2026-05-14 |
| 34. 技术实现（选型、数据模型、状态） | 1/1 | Complete   | 2026-05-14 |
| 27. K8s 详情页与操作 | 5/5 | Complete | 2026-05-11 |
| 28. 仪表盘增强 | 2/2 | Complete | 2026-05-11 |
| 29. Prometheus 告警规则 | 4/4 | Complete | 2026-05-12 |
| 30. 执行历史增强 | 2/2 | Complete | 2026-05-13 |

---

*详细历史记录见: .planning/milestones/*
