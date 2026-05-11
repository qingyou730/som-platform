# Phase 28: 仪表盘增强 - Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

## Phase Boundary

仪表盘显示真实数据（在线用户数、活跃角色、监控节点数、执行统计），数据使用 Redis 缓存。DASH-01~DASH-08 共 8 个需求，全部在本阶段 scope 内。

## Implementation Decisions

### 在线用户追踪 (DASH-02)

- **D-01:** 使用 **Redis Sorted Set** 存储在线用户
  - Key: `users:online`
  - Member: user_id (uint as string)
  - Score: Unix timestamp (秒级)
  - 每次 API 请求时执行 `ZADD users:online <timestamp> <user_id>`
- **D-02:** 在线判定阈值为 **10 分钟**：用户超过 10 分钟无 API 请求则视为离线
  - 查询在线用户数：`ZCOUNT users:online <now-600> <now>`
  - 清理过期用户：`ZREMRANGEBYSCORE users:online 0 <now-600>` (可由后台 goroutine 定期清理)
- **D-03:** 新建 **OnlineTracker 中间件**，职责单一，专门负责每次请求更新 last_seen 时间戳

### Dashboard API 设计 (DASH-07, DASH-08)

- **D-04:** 多个独立接口返回各指标，非单一聚合接口：
  - `GET /api/dashboard/online-users` — 在线用户数
  - `GET /api/dashboard/active-roles` — 活跃角色数
  - `GET /api/dashboard/monitoring-nodes` — Prometheus targets 数量
  - `GET /api/dashboard/execution-stats` — 今日执行次数和成功率
- **D-05:** 前端使用 **TanStack Query `refetchInterval: 60000`**（每分钟轮询）

### Redis 缓存策略 (DASH-06)

- **D-06:** 各指标使用**独立 TTL**，非统一 60s：
  - 在线用户：30s（高频变化）
  - 活跃角色：5min（日内变化）
  - 监控节点：5min（配置相对稳定）
  - 执行统计：60s（日内多次执行）
- **D-07:** 缓存 key 前缀统一为 `dashboard:`，如 `dashboard:online_users`，方便统一管理

### 活跃角色统计 (DASH-03)

- **D-08:** 活跃角色 = 当日（00:00~now）在 **AuditLog** 中有操作记录的用户的角色 DISTINCT 计数
  - SQL: `SELECT COUNT(DISTINCT users.role_id) FROM audit_logs JOIN users ON audit_logs.user_id = users.id WHERE DATE(audit_logs.created_at) = CURDATE() AND audit_logs.action != 'GET'`

### 执行统计 (DASH-05)

- **D-09:** 执行成功率 = success / (success + failed + partial + cancelled) * 100%
  - 不计入 pending 和 running（进行中状态）
- **D-10:** 今日执行次数 = 当日 00:00~now 所有 executions 数量（不含 pending）

### 执行统计 (DASH-05)

- **D-09:** 执行成功率 = success / (success + failed + partial + cancelled) * 100%
  - 不计入 pending 和 running（进行中状态）
- **D-10:** 今日执行次数 = 当日 00:00~now 所有 executions 数量（不含 pending）

## Canonical References

Downstream agents MUST read these before planning or implementing.

### Project Standards
- `.planning/ROADMAP.md` § Phase 28 — DASH-01~DASH-08 requirements
- `.planning/REQUIREMENTS.md` §2 — 仪表盘增强 (DASH-01~DASH-08)
- `.planning/STATE.md` — Phase 28 当前状态

### Backend Patterns
- `middleware/audit.go` — AuditLog 中间件，所有写操作异步记录到 audit_logs 表，DASH-03 统计来源
- `services/execution_svc.go` — ExecutionService，执行状态枚举（pending/running/success/failed/partial/cancelled），DASH-05 计算成功率
- `services/pubsub_service.go` — Redis go-redis/v9 使用示例
- `routes/monitoring.go` — PrometheusConfigService 已有的监控相关接口

### Frontend Patterns
- `frontend/src/pages/DashboardPage.tsx` — 现有仪表盘页面，4 个 Statistic 卡片，DASH-07 需替换硬编码值
- `frontend/src/api/` — API client 目录，需新增 dashboard 相关 API

### No external specs — requirements fully captured in decisions above

## Existing Code Insights

### Reusable Assets
- **AuditLog middleware** (`middleware/audit.go`): 异步 goroutine 写入，不阻塞请求；DASH-03 统计来源
- **Redis go-redis/v9**: 已在 `pubsub_service.go` 和 `execution_svc.go` 中使用，Sorted Set 命令（ZADD/ZCOUNT/ZREMRANGEBYSCORE）直接可用
- **Ant Design Statistic**: 仪表盘已有 4 个 Statistic 卡片组件，直接复用

### Established Patterns
- **异步 middleware**: AuditLog 用 goroutine 异步写入，在线追踪也应异步执行，避免影响 API 响应时间
- **TanStack Query**: Phase 27 中 K8s 列表页已使用 `refetchInterval`，DASH-08 直接复用
- **Response format**: `{code, message, data}` 统一格式

### Integration Points
- **Backend route**: `routes/router.go` 中注册新的 `/api/dashboard/*` 路由组
- **Frontend API**: `frontend/src/api/` 下新建 `dashboard.ts`，各指标独立 Query
- **Redis key**: `users:online` (Sorted Set), `dashboard:*` (各指标缓存)

## Specific Ideas

- 在线用户追踪用独立中间件（OnlineTracker），不耦合 AuditLog，职责清晰
- 各指标独立接口 + 独立缓存 TTL，符合 DASH-06 缓存策略要求
- 执行统计 SQL 直接查询 execution 表，不走 ORM 以保证性能

## Deferred Ideas

None — discussion stayed within phase scope.

---

*Phase: 28-Dashboard*
*Context gathered: 2026-05-11*
