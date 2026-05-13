# Roadmap: SOM-Platform

## Milestones

- ✅ **v1.0 MVP** — SHIPPED 2026-04-22
- ✅ **v1.1 自动化运维触发** — SHIPPED 2026-04-27
- ✅ **v1.2 K8s 集群管理** — SHIPPED 2026-04-28
- ✅ **v1.3 用户管理与注册审批** — SHIPPED 2026-04-29
- ✅ **v1.4 用户管理 UI 改进** — SHIPPED 2026-05-07
- ✅ **v1.5 Kubernetes 菜单栏全面分页** — SHIPPED 2026-05-08
- ✅ **v2.0 全链路错误追踪与结构化日志** — SHIPPED 2026-05-09
- 🚧 **v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强** — Phase 27-30 (planning)

## Phases

- [x] **Phase 27: K8s 详情页与操作** - Service 详情页、Deployment/Pod/Service 写操作（扩缩容、重启、删除） (completed 2026-05-09)
- [x] **Phase 28: 仪表盘增强** - 在线用户统计、Redis 缓存、真实数据展示 (completed 2026-05-11)
- [ ] **Phase 29: Prometheus 告警规则** - 告警规则 CRUD、PromQL 验证
- [ ] **Phase 30: 执行历史增强** - 多条件过滤、数据库索引优化、N+1 查询修复

## Phase Details

### Phase 27: K8s 详情页与操作
**Goal**: 用户可以查看 K8s 资源详情并进行写操作（扩缩容、重启、删除），所有删除操作带二次确认
**Depends on**: Phase 26 (v2.0 完成)
**Requirements**: K8S-01, K8S-02, K8S-03, K8S-04, K8S-05, K8S-06, K8S-07, K8S-08, K8S-09, K8S-10
**Success Criteria** (what must be TRUE):
  1. 用户可以在 Service 详情页查看名称、命名空间、类型、标签、选择器、端口映射、关联 Pod
  2. 用户可以从 Service 详情页跳转至关联的 Pod 列表
  3. 用户可以在 Deployment 详情页对 Deployment 进行扩缩容（设置副本数）
  4. 用户可以在 Deployment 详情页重启 Deployment（删除 Pod 触发重建）
  5. 用户可以在 Deployment/Pod/Service 详情页删除资源（带二次确认，需输入资源名称）
  6. 删除操作前显示影响范围（如"将删除 N 个 Pod"）
  7. K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试
**Plans**: 3 plans in 2 waves
**Plan list**:
- [x] 27-01-PLAN.md — Service 详情页新建（K8S-01, K8S-02）
- [x] 27-02-PLAN.md — Deployment 写操作（扩缩容/重启/删除，K8S-03~K8S-06, K8S-09, K8S-10）
- [x] 27-03-PLAN.md — Pod/Service 删除操作（K8S-07, K8S-08, K8S-09, K8S-10）
**UI hint**: yes

### Phase 28: 仪表盘增强
**Goal**: 仪表盘显示真实数据（在线用户数、活跃角色、监控节点数、执行统计），数据使用 Redis 缓存
**Depends on**: Phase 27
**Requirements**: DASH-01, DASH-02, DASH-03, DASH-04, DASH-05, DASH-06, DASH-07, DASH-08
**Success Criteria** (what must be TRUE):
  1. 仪表盘显示当前在线用户数（每分钟刷新）
  2. 在线用户追踪使用 Redis 实现，用户每次 API 请求时更新 last_seen 时间戳
  3. 仪表盘显示活跃角色数（当日有操作的角色数量）
  4. 仪表盘显示监控节点数（已配置的 Prometheus targets 数量）
  5. 仪表盘显示今日执行次数和执行成功率
  6. 仪表盘所有卡片显示真实数据（替代硬编码 0 值）
  7. 仪表盘数据使用 Redis 缓存（60s TTL）
**Plans**: 2 plans in 2 waves
**Plan list**:
- [x] 28-01-PLAN.md — 后端基础设施（OnlineTracker中间件 + DashboardService + Controller + Routes）[Wave 1]
- [x] 28-02-PLAN.md — 前端集成（Dashboard API Client + DashboardPage TanStack Query）[Wave 2]
**UI hint**: yes

### Phase 29: Prometheus 告警规则
**Goal**: 用户可以查看、创建、编辑、删除 Prometheus 告警规则，PromQL 表达式需通过语法验证
**Depends on**: Phase 28
**Requirements**: ALERT-01, ALERT-02, ALERT-03, ALERT-04, ALERT-05, ALERT-06, ALERT-07, ALERT-08
**Success Criteria** (what must be TRUE):
  1. 用户可以查看告警规则列表（名称、标签、告警条件、状态）
  2. 用户可以查看单条告警规则的详细信息
  3. 用户可以创建新的告警规则（名称、标签、PromQL 表达式、持续时间、严重程度）
  4. 用户可以编辑已有的告警规则
  5. 用户可以删除告警规则（带二次确认）
  6. 创建/编辑告警规则时对 PromQL 表达式进行语法验证，验证通过后才允许保存
  7. 告警规则变更通过 Prometheus API 同步到 Prometheus server
**Plans**: 4 plans in 4 waves
**Plan list**:
- [ ] 29-01-PLAN.md — 后端基础设施（AlertRule Model + Service + Controller + Routes + K8s YAML 导出）[Wave 1]
- [ ] 29-02-PLAN.md — 前端 API 基础设施（Types + API Client + TanStack Query Hooks）[Wave 2]
- [ ] 29-03-PLAN.md — 前端 UI 组件（List + Drawer + Form 组件）[Wave 3]
- [ ] 29-04-PLAN.md — 路由与创建/编辑页面（Create/Edit 页面 + App.tsx 路由）[Wave 4]
**UI hint**: yes

### Phase 30: 执行历史增强
**Goal**: 执行历史支持多条件过滤（时间范围、状态、脚本名称、主机名称），查询性能优化
**Depends on**: Phase 29
**Requirements**: EXEC-01, EXEC-02, EXEC-03, EXEC-04, EXEC-05, EXEC-06, EXEC-07
**Success Criteria** (what must be TRUE):
  1. 用户可以按时间范围过滤执行历史记录
  2. 用户可以按执行状态（成功/失败/运行中）过滤执行历史记录
  3. 用户可以按脚本名称过滤执行历史记录
  4. 用户可以按主机名称过滤执行历史记录
  5. 执行历史列表 API 支持多条件组合过滤
  6. 执行历史查询使用数据库索引优化（created_at, status, script_id）
  7. 修复执行历史 N+1 查询问题，主机名称使用批量查询
**Plans**: 2 plans in 2 waves
**Plan list**:
- [ ] 30-01-PLAN.md — 后端过滤基础设施 + N+1修复 + 索引迁移 [Wave 1]
- [ ] 30-02-PLAN.md — 前端过滤器 UI 组件 [Wave 2]
**UI hint**: yes

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 27. K8s 详情页与操作 | 5/5 | Complete    | 2026-05-11 |
| 28. 仪表盘增强 | 2/2 | Complete    | 2026-05-11 |
| 29. Prometheus 告警规则 | 0/4 | Not started | - |
| 30. 执行历史增强 | 0/2 | Not started | - |

## Research Notes

**Key findings from v2.1 research:**
- K8s 写操作需使用 resourceVersion + 409 Conflict 重试机制
- Dashboard 需 Redis 缓存（60s TTL）避免轮询压力
- Alert rules 需 PromQL 验证后再保存
- Execution history 需添加复合索引 (created_at, status, script_id) + 批量查询修复 N+1

**No new libraries required.** All features use existing stack (client-go, Redis, GORM, TanStack Query).
