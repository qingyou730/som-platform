# Phase 4: Service Layer & SSH Client - Context

**Gathered:** 2026-04-23
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 4 delivers: SSH 执行服务层，支持异步任务提交、串行执行模式、状态跟踪和任务取消。核心依赖 Phase 3 建立的凭证/主机/脚本数据模型。

</domain>

<decisions>
## Implementation Decisions

### Execution API Design
- **D-01:** 执行请求体包含 `script_id` + `host_ids`（数组）
  - 理由：用户选择已存在的脚本和主机，职责清晰
- **D-02:** `execution_id` 使用雪花算法生成
  - 理由：时间有序，可读性好
- **D-03:** API 立即返回 202 + `execution_id`，执行异步进行
  - 理由：用户体验好，无需等待长时间执行
  - 前端通过 WebSocket/轮询获取执行进度（Phase 5/6 实现）

### Async Execution Mechanism
- **D-04:** 使用 Redis 消息队列作为异步执行后端
  - 理由：用户明确要求，项目已有 Redis 规划
  - 注意：需提供 Docker 部署 Redis 的方式（国内环境友好）
  - Worker 从队列消费任务，执行并更新状态

### Cancellation Mechanism
- **D-05:** 使用 Go Context cancel + 断开 SSH 连接实现取消
  - 理由：Go 标准方式，与 Redis 队列配合良好
  - 用户取消请求 → 发送 cancel 信号 → Worker 关闭 SSH session

### Execution State Tracking
- **D-06:** 执行状态使用 MySQL 持久化
  - 理由：与现有模型层一致，查询方便，适合中小规模
- **D-07:** Execution Record 扩展字段：
  - `execution_id`, `script_id`, `hosts`（JSON 数组）, `status`
  - `created_by`, `created_at`, `started_at`, `finished_at`, `output_summary`
- **D-08:** 采用父子表设计：
  - `Execution` 主记录：总览信息
  - `HostExecution` 明细记录：每台主机的执行结果
  - 理由：串行执行时需要独立跟踪每台主机的状态

### Permission Control
- **D-09:** 仅管理员（admin 角色）可以提交执行请求（PERM-01）
- **D-10:** 普通用户可以查看执行记录（PERM-02）
  - 理由：Casbin 策略控制，Phase 1 已建立 RBAC 模式

### Claude's Discretion
- Redis 连接配置细节（host/port/password）
- 雪花算法 worker ID 分配策略
- WebSocket 进度推送机制（Phase 5 决定）
- 输出日志的存储策略（Phase 5 决定）

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase Context
- `.planning/ROADMAP.md` §Phase 4 — Phase 4 goal, success criteria, requirements EXEC-01~03, EXEC-07, PERM-01~02
- `.planning/REQUIREMENTS.md` §EXEC — 执行引擎需求定义

### Prior Phase Context
- `.planning/phases/03-data-models-encryption-foundation/03-CONTEXT.md` — Phase 3 established: AES-256-GCM encryption (AES_KEY env var), Credential/Host/Script models, SSH test patterns (sync single 30s timeout, async batch semaphore 5 concurrent)
- `.planning/phases/02-core-platform-production/02-CONTEXT.md` — Established patterns: Gin + GORM + React + Ant Design,分层架构

### Project Requirements
- `.planning/PROJECT.md` — Project vision, tech stack (Go 1.24+, React 19, MySQL 8.0)
- `.planning/STATE.md` §Accumulated Context — Prior decisions including "SSH直接执行" and "WebSocket实时日志"

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `models/credential.go`, `models/host.go`, `models/script.go` — Phase 3 数据模型
- `services/credential_svc.go`, `services/host_svc.go`, `services/script_svc.go` — Phase 3 服务层
- `pkg/crypto/` — AES-256-GCM 加密实现，EXEC-01 凭证解密时需要
- `services/casbin_service.go` — RBAC 策略，PERM-01/02 需要扩展执行策略
- `routes/router.go` — API 路由注册

### Established Patterns
- 分层架构：controller/service/model
- 统一响应格式：`{code, message, data}`
- GORM + MySQL：模型定义风格

### Integration Points
- Phase 5: Execution State 更新需对接 WebSocket 推送
- Phase 5: 执行历史查询接口
- Phase 6: 前端执行页面

</code_context>

<specifics>
## Specific Ideas

- Redis 部署需提供 docker-compose.yml（国内环境友好）
- 雪花算法 worker ID 可使用 Pod 名或配置文件指定
- SSH 执行时解密凭证使用 Phase 3 的 crypto pkg

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 脚本参数化执行（SCRIPT-04）→ Phase 6 或 v2
- 并行执行模式（EXEC-06）→ Phase 5
- WebSocket 实时日志（EXEC-05）→ Phase 5
- 执行审批工作流 → v2

</deferred>

---

*Phase: 04-service-layer-ssh-client*
*Context gathered: 2026-04-23*
