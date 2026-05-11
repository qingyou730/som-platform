# Phase 28: 仪表盘增强 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-11
**Phase:** 28-仪表盘增强
**Areas discussed:** Redis数据结构+阈值, API设计+缓存策略, 活跃角色统计来源, 更新位置

---

## Redis 数据结构 + 阈值

| Option | Description | Selected |
|--------|-------------|----------|
| Sorted Set (推荐) | Key: users:online，ZADD score=时间戳，支持 ZCOUNT 查询 N 分钟内活跃用户 | ✓ |
| Hash (per-user key) | 每用户一个 key: user:<id>:online，SETEX 5 分钟自动过期，COUNT 需要 SCAN 遍历 | |

**User's choice:** Sorted Set (推荐)
**Notes:** ZADD 性能好，ZCOUNT 可以高效查询时间范围内的用户数

---

| Option | Description | Selected |
|--------|-------------|----------|
| 5 分钟 | 平衡实时性和噪音，用户思考/阅读时不会频繁请求 | |
| 10 分钟 (推荐) | 更稳定，减少因页面静默导致的频繁上下线 | ✓ |
| 1 分钟 | 最实时，但频繁请求的页面（如监控大屏）会产生噪音 | |

**User's choice:** 10 分钟 (推荐)
**Notes:** 用户选择推荐值

---

## API 设计 + 缓存策略

| Option | Description | Selected |
|--------|-------------|----------|
| 单接口 /api/dashboard/stats | 一次请求返回所有指标，保证数据一致性，但一个慢指标阻塞全部 | |
| 多接口独立查询 (推荐) | /online-users, /active-roles, /monitoring-nodes, /execution-stats 独立；各指标可设置不同刷新频率和缓存 TTL | ✓ |

**User's choice:** 多接口独立查询 (推荐)
**Notes:** 独立接口灵活性更高，可以为不同指标设置不同的刷新策略

---

| Option | Description | Selected |
|--------|-------------|----------|
| 统一 60s | 简单一致，符合 DASH-06 要求，简化实现 | |
| 分指标独立 TTL (推荐) | 在线用户 30s（高频），监控节点 5min（低频），执行统计 60s | ✓ |

**User's choice:** 分指标独立 TTL (推荐)
**Notes:** 用户选择推荐值

---

## 活跃角色统计来源

| Option | Description | Selected |
|--------|-------------|----------|
| AuditLog 查询 (推荐) | 已有 AuditLog 中间件记录所有写操作，查询当日有操作记录的用户对应的角色 DISTINCT | ✓ |
| 用户登录表查询 | 基于用户最后登录时间，查询当日登录用户对应的角色 | |

**User's choice:** AuditLog 查询 (推荐)
**Notes:** 复用现有 AuditLog 中间件数据，统计"有操作的角色"而非"登录的角色"

---

## 更新位置

| Option | Description | Selected |
|--------|-------------|----------|
| 复用 AuditLog 中间件 (推荐) | AuditLog 已经是 goroutine 异步写入，在此追加 ZADD，零新增中间件开销 | |
| 新建 OnlineTracker 中间件 | 独立中间件，职责单一，但增加一个 middleware 链路 | ✓ |

**User's choice:** 新建 OnlineTracker 中间件
**Notes:** 用户选择职责分离，新建独立中间件

---

## Claude's Discretion

执行统计的成功率计算方式未做讨论，按业界常规做法处理：
- 成功率 = success / (success + failed + partial + cancelled) * 100%
- pending 和 running 不计入（进行中状态）
- 如有特殊需求可在 planning 阶段补充

## Deferred Ideas

None — discussion stayed within phase scope.
