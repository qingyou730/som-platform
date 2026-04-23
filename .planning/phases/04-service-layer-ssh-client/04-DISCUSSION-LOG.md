# Phase 4: Service Layer & SSH Client - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-23
**Phase:** 04-service-layer-ssh-client
**Areas discussed:** Execution API Design, Async Execution Mechanism, Cancellation Mechanism, Execution State Tracking

---

## Execution API Design

| Option | Description | Selected |
|--------|-------------|----------|
| script_id + host_ids（推荐） | 用户选择已存在的脚本和主机，更清晰简单 | ✓ |
| script_id + host_ids + 参数 | 支持脚本参数化执行，v2 考虑 | |
| 仅 host_ids，script_content 内联 | 灵活性更高但安全性更难保证 | |

**User's choice:** script_id + host_ids（推荐）
**Notes:** -

---
## Execution ID Format

| Option | Description | Selected |
|--------|-------------|----------|
| UUID v4（推荐） | 无中心化依赖，全球唯一 | |
| 雪花算法 | 时间有序，可读性更好 | ✓ |
| 自增整数 | 简单但分布式不友好 | |

**User's choice:** 雪花算法
**Notes:** -

---
## Async Response Pattern

| Option | Description | Selected |
|--------|-------------|----------|
| 一次性返回 execution_id（推荐） | 立即返回 202，用户通过 WebSocket/轮询获取进度 | ✓ |
| 前端需等全部执行完才返回 | 简单但失去异步意义 | |

**User's choice:** 一次性返回 execution_id（推荐）
**Notes:** -

---
## Async Execution Mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| Goroutine + Channel（推荐） | 轻量，无需额外依赖，适合中小规模并发 | |
| 内嵌 Job Queue | 支持任务持久化和重启恢复，更复杂 | |
| 外部消息队列 | 需要额外部署 Redis/RabbitMQ | |

**User's choice:** 使用redis消息队列的方式,到时候要提供再docker部署redis的方式(国内),目前没有redis组件
**Notes:** 使用redis消息队列的方式,到时候要提供再docker部署redis的方式(国内),目前没有redis组件

---
## Cancellation Mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| Context cancel + 断开连接（推荐） | Go context 取消 signal，触发 SSH session 关闭 | ✓ |
| 专用 cancel channel | 每任务独立 channel，更精细控制 | |
| Syscall SIGINT | 向 SSH 进程发送中断信号 | |

**User's choice:** Context cancel + 断开连接（推荐）
**Notes:** -

---
## Execution State Persistence

| Option | Description | Selected |
|--------|-------------|----------|
| MySQL（推荐） | 与现有模型层一致，查询方便，适合中小规模 | ✓ |
| Redis + MySQL 混合 | 状态存 Redis 保证高性能，定期刷 MySQL | |
| 纯 Redis | 高性能但持久性弱，需额外处理 | |

**User's choice:** MySQL（推荐）
**Notes:** -

---
## Execution Record Fields

| Option | Description | Selected |
|--------|-------------|----------|
| 核心字段（推荐） | execution_id, script_id, hosts, status, created_by, created_at | |
| 扩展字段 | + started_at, finished_at, output_summary | ✓ |
| 精简字段 | 仅 execution_id, script_id, status | |

**User's choice:** 扩展字段
**Notes:** -

---
## Execution Record Model

| Option | Description | Selected |
|--------|-------------|----------|
| 父子表（推荐） | Execution 总记录 + HostExecution 每主机明细 | ✓ |
| 单表扁平 | 所有字段放一张表，hosts 用 JSON 数组 | |

**User's choice:** 父子表（推荐）
**Notes:** -

---
## Claude's Discretion

- Redis 连接配置细节（host/port/password）
- 雪花算法 worker ID 分配策略
- WebSocket 进度推送机制（Phase 5 决定）
- 输出日志的存储策略（Phase 5 决定）

## Deferred Ideas

- 脚本参数化执行（SCRIPT-04）→ Phase 6 或 v2
- 并行执行模式（EXEC-06）→ Phase 5
- WebSocket 实时日志（EXEC-05）→ Phase 5
- 执行审批工作流 → v2
