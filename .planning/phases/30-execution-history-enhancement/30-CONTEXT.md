# Phase 30: 执行历史增强 - Context

**Gathered:** 2026-05-12
**Status:** Ready for planning

## Phase Boundary

**Goal**: 执行历史支持多条件过滤（时间范围、状态、脚本名称、主机名称），查询性能优化

**Scope**:
- 多条件组合过滤 API（时间范围、状态、脚本、主机）
- 数据库索引优化（created_at, status, script_id）
- N+1 查询修复（主机名称批量查询）
- 前端过滤 UI 组件

## Implementation Decisions

### 过滤策略与 API 设计

- **D-01**: 保留 GET `/api/v1/executions` 扩展可选参数，不新建端点
- **D-02**: 过滤参数格式：
  - `rangeStart` / `rangeEnd`：ISO 8601 格式时间（例：`2026-05-01T00:00:00Z`）
  - `statuses`：逗号分隔多值（例：`success,failed,running`）
  - `scriptIds`：逗号分隔多值（例：`1,2,3`）
  - `hostIds`：逗号分隔多值（例：`1,2,3`）
- **D-03**: 后端查询构建方式由研究者决定（原生 SQL vs GORM 动态查询）

### 前端过滤 UI 设计

- **D-04**: 过滤器布局：表格上方始终展开，无需折叠/展开切换
- **D-05**: 过滤组件使用 Ant Design 组件库（与现有 UI 风格一致）
- **D-06**: 脚本名称和主机名称过滤：Ant Design Select + 搜索功能（autocomplete）
- **D-07**: 时间范围选择：预设快捷选项（今天、最近7天、最近30天）+ 自定义日期范围选择器

### N+1 查询修复

- **D-08**: N+1 修复方案交给研究者评估后决定最佳实现方式

### 索引设计与迁移

- **D-09**: 索引策略：复合索引 + 单字段索引混合
  - 复合索引：`created_at + status`（最常用组合）
  - 单字段索引：`script_id`（独立查询场景）
- **D-10**: 迁移方式：新建独立迁移文件（`migrations/007_executions_indexes.up.sql`）

### Claude's Discretion

以下领域研究者可自行决定实现方式：
- GORM 动态查询构建方式（原生链式 vs 条件组装）
- N+1 批量查询的具体 SQL 策略
- 前端 autocomplete 的 API 设计（是否复用现有列表 API 或新建搜索 API）
- 预设快捷时间的具体文案和顺序

## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Models & Services
- `models/execution.go` — Execution 和 HostExecution 数据模型
- `services/execution_svc.go` — ExecutionService.ListExecutions 和 ListExecutionResponses（N+1 问题所在）
- `controllers/execution_controller.go` — ExecutionController.ListExecutions 当前无过滤参数

### Frontend
- `frontend/src/pages/Operations/ExecutionsPage.tsx` — 当前无过滤 UI
- `frontend/src/hooks/useExecutions.ts` — TanStack Query hooks
- `frontend/src/api/operations.ts` — Execution API 类型和客户端

### Database
- `models/init.go` — AutoMigrate 配置和 runCustomMigrations 示例

### Requirements
- `.planning/ROADMAP.md` §Phase 30 — EXEC-01~EXEC-07 Success Criteria

## Existing Code Insights

### Reusable Assets
- **Ant Design Select 组件**：带搜索功能的 autocomplete，已有组件可复用
- **TanStack Query hooks**：`useExecutions` 已有分页逻辑，扩展为支持过滤参数
- **executionApi.list**：现有列表 API，扩展 query params 即可

### Established Patterns
- **Phase 28 Dashboard**: Redis 缓存模式（60s TTL），研究者可参考但执行历史不一定需要缓存
- **Phase 29 AlertRules**: 自定义迁移模式（runCustomMigrations），Phase 30 改用独立迁移文件

### Integration Points
- **ExecutionController.ListExecutions**：添加 query 参数解析，透传给 service
- **ExecutionsPage.tsx**：表格上方新增 FilterBar 组件，useExecutions hook 扩展 filter 参数

## Specific Ideas

- 预设快捷时间：「今天」「最近7天」「最近30天」
- 状态多选：pending / running / success / failed / partial / cancelled
- 迁移文件名：`migrations/007_executions_indexes.up.sql`（延续 Phase 29 的迁移编号）

## Deferred Ideas

### Tech Debt (not in Phase 30 scope)
- `execution-history-no-records-displayed` — 记录显示问题，待 investigating
- `260508-lt4-execution-history-host-column` — 主机列缺失

---

*Phase: 30-执行历史增强*
*Context gathered: 2026-05-12*
