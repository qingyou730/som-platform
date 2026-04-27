# Roadmap: SOM-Platform

**Project:** 运维自动化统一入口平台
**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角的问题

## Milestones

- ✅ **v1.0 MVP** — Phases 1-2 (shipped 2026-04-22)
- 🚧 **v1.1** — Phases 3-6 (in progress)
- 📋 **v2.0** — Future milestone

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1-2) - SHIPPED 2026-04-22</summary>

### Phase 1: Foundation & Auth
**Goal**: 基础框架：项目脚手架、配置、数据库模型、认证授权
**Plans**: 6 plans

Plans:
- [x] 01-01: Backend scaffold, config, logger, database, models
- [x] 01-02: JWT middleware, auth endpoints, Casbin RBAC
- [x] 01-03: Audit middleware, CORS, circuit breaker, routes, user/menu APIs
- [x] 01-04: Frontend scaffold, API client, auth pages
- [x] 01-05: Main layout, sidebar, dashboard, protected routes
- [x] 01-06: Build verification, e2e test, human checkpoint

### Phase 2: Core Platform & Production
**Goal**: 核心平台：监控告警、资产管理、K8s部署、生产就绪
**Plans**: 6 plans

Plans:
- [x] 02-01: Prometheus metrics integration, dynamic dashboard
- [x] 02-02: AlertManager alerts display, SSE real-time push
- [x] 02-03: Asset management (servers, services, tags)
- [x] 02-04: Kubernetes deployment with Helm, health checks, HPA
- [x] 02-05: Frontend monitoring pages integration
- [x] 02-06: Production readiness verification

</details>

### ✅ v1.1 自动化运维触发 (Complete)

**Milestone Goal:** 提供脚本托管和远程执行能力，支持 SSH 主机管理和实时日志回显

- [x] **Phase 3: Data Models & Encryption Foundation** - 数据模型 + AES-256-GCM 加密 (WAVE1, WAVE2, WAVE3 complete)
- [x] **Phase 4: Service Layer & SSH Client** - CRUD服务 + SSH连接测试 (completed 2026-04-23)
- [x] **Phase 5: Execution Engine & WebSocket** - 异步执行 + WebSocket实时日志 (completed 2026-04-23)
- [x] **Phase 6: Frontend & Integration** - React页面 + WebSocket客户端 (completed 2026-04-27)

## Phase Details

### Phase 3: Data Models & Encryption Foundation
**Goal**: 建立加密存储的数据模型层，支持 SSH 凭证、主机和脚本的持久化
**Depends on**: Phase 2
**Requirements**: CRED-01, CRED-02, CRED-03, CRED-04, HOST-01, HOST-02, HOST-03, HOST-04, SCRIPT-01, SCRIPT-02, SCRIPT-03
**Success Criteria** (what must be TRUE):
  1. 用户可以添加 SSH 密码凭证（名称+用户名+密码），密码使用 AES-256-GCM 加密存储
  2. 用户可以添加 SSH 私钥凭证（名称+用户名+私钥内容），私钥使用 AES-256-GCM 加密存储
  3. 用户可以查看/编辑/删除凭证列表（私钥内容不可见），凭证可被多主机共享
  4. 用户可以添加 SSH 主机（名称+IP/主机名+端口+标签），并关联默认凭证
  5. 用户可以测试单台主机连接，或批量测试多台主机连接状态
  6. 用户可以上传脚本到数据库，支持 bash/sh/python3 解释器白名单
  7. 用户可以查看/编辑/删除脚本列表
**Plans**: 4 plans (WAVE1-4)

### Phase 4: Service Layer & SSH Client
**Goal**: 实现 SSH 执行逻辑，支持异步任务提交和状态跟踪
**Depends on**: Phase 3
**Requirements**: EXEC-01, EXEC-02, EXEC-03, EXEC-07, PERM-01, PERM-02
**Success Criteria** (what must be TRUE):
  1. 用户选择脚本+目标主机列表提交执行请求，API立即返回 202 + execution_id
  2. 系统支持串行执行模式（逐台主机顺序执行）
  3. 系统正确跟踪执行状态：pending → running → success | failed | partial
  4. 用户可以取消正在执行的任务（发送取消信号到 SSH 会话）
  5. 仅管理员（admin角色）可以执行脚本，普通用户仅可查看执行记录
**Plans**: 2 plans

Plans:
- [x] 04-01-PLAN.md — Foundation: Execution models + Redis config + Execution service
- [x] 04-02-PLAN.md — Wiring: SSH executor + Worker + Controller + Routes + Casbin policies

### Phase 5: Execution Engine & WebSocket
**Goal**: 完整的执行引擎，支持并行执行和 WebSocket 实时日志回显
**Depends on**: Phase 4
**Requirements**: EXEC-04, EXEC-05, EXEC-06
**Success Criteria** (what must be TRUE):
  1. 系统支持并行执行模式（多台主机同时执行）
  2. 用户可以查询执行历史（列表+详情），包含执行时间、目标、状态、输出摘要
  3. 执行过程中，浏览器通过 WebSocket 接收实时输出（类似终端回显）
**Plans**: 3 plans

Plans:
- [x] 05-01-PLAN.md — Parallel Execution Mode (EXEC-06)
- [x] 05-02-PLAN.md — WebSocket Real-time Streaming (EXEC-05)
- [x] 05-03-PLAN.md — Execution History API (EXEC-04)

### Phase 6: Frontend & Integration
**Goal**: 前端 UI 集成，提供完整的自动化运维操作界面
**Depends on**: Phase 5
**Requirements**: (Frontend integration of all v1.1 features)
**Success Criteria** (what must be TRUE):
  1. 用户可以在前端管理 SSH 凭证（添加/编辑/删除密码和私钥凭证）
  2. 用户可以在前端管理 SSH 主机（添加/编辑/删除，关联凭证，测试连接）
  3. 用户可以在前端管理脚本（上传/编辑/删除，选择解释器）
  4. 用户可以在前端提交脚本执行（选择脚本+目标主机，选择串行/并行模式）
  5. 用户可以在前端查看执行历史列表和详情
  6. 用户可以在前端通过 WebSocket 实时查看执行日志
**Plans**: 5 plans

Plans:
- [x] 06-01-PLAN.md — Foundation: API client + WebSocket hook + Sidebar navigation + Routes
- [x] 06-02-PLAN.md — Credentials page + CredentialModal (password/private_key)
- [x] 06-03-PLAN.md — Hosts page + HostModal (with credential association, connection test)
- [x] 06-04-PLAN.md — Scripts page + ScriptModal (with interpreter selection)
- [x] 06-05-PLAN.md — Executions page + ExecutionDetailPage (with WebSocket streaming, OutputViewer)

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Auth | v1.0 | 6/6 | Complete | 2026-04-22 |
| 2. Core Platform & Production | v1.0 | 6/6 | Complete | 2026-04-22 |
| 3. Data Models & Encryption | v1.1 | 4/4 | Complete | 2026-04-23 |
| 4. Service Layer & SSH Client | v1.1 | 2/2 | Complete   | 2026-04-23 |
| 5. Execution Engine & WebSocket | v1.1 | 3/3 | Complete   | 2026-04-23 |
| 6. Frontend & Integration | v1.1 | 5/5 | Complete   | 2026-04-27 |

---

*Created: 2026-04-22*
*Last updated: 2026-04-27 - v1.1 milestone complete (all phases finished)*
