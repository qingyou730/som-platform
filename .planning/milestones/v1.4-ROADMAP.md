---
gsd_state_version: 1.0
milestone: v1.4
milestone_name: 用户管理 UI 改进
status: planning
last_updated: "2026-04-29"
progress:
  total_phases: 17
  completed_phases: 14
  total_plans: 52
  completed_plans: 52
---

# Roadmap: SOM-Platform

**Project:** 运维自动化统一入口平台
**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角的问题

## Milestones

- [x] **v1.0 MVP** — Phases 1-2 (shipped 2026-04-22)
- [x] **v1.1 自动化运维触发** — Phases 3-6 (shipped 2026-04-27)
- [x] **v1.2 K8s 集群管理** — Phases 7-10 (shipped 2026-04-28)
- [x] **v1.3 用户管理与注册审批** — Phases 11-14 (shipped 2026-04-29)
- [ ] **v1.4 用户管理 UI 改进** — Phases 15-17 (in progress)

## Phases

<details>
<summary>v1.0 MVP (Phases 1-2) - SHIPPED 2026-04-22</summary>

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

<details>
<summary>v1.1 自动化运维触发 (Phases 3-6) - SHIPPED 2026-04-27</summary>

**Milestone Goal:** 提供脚本托管和远程执行能力，支持 SSH 主机管理和实时日志回显

### Phase 3: Data Models & Encryption Foundation
**Goal**: 建立加密存储的数据模型层，支持 SSH 凭证、主机和脚本的持久化
**Depends on**: Phase 2
**Requirements**: CRED-01~04, HOST-01~04, SCRIPT-01~03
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

### Phase 5: Execution Engine & WebSocket
**Goal**: 完整的执行引擎，支持并行执行和 WebSocket 实时日志回显
**Depends on**: Phase 4
**Requirements**: EXEC-04, EXEC-05, EXEC-06
**Success Criteria** (what must be TRUE):
  1. 系统支持并行执行模式（多台主机同时执行）
  2. 用户可以查询执行历史（列表+详情），包含执行时间、目标、状态、输出摘要
  3. 执行过程中，浏览器通过 WebSocket 接收实时输出（类似终端回显）
**Plans**: 3 plans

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

</details>

<details>
<summary>v1.2 K8s 集群管理 (Phases 7-10) - SHIPPED 2026-04-28</summary>

**Milestone Goal:** 多集群 K8s 纳管，提供统一的容器编排可视化管理入口

#### Phase 7: Data Models + Kubeconfig Foundation
**Goal**: 建立 K8s 集群接入层，支持多集群注册和加密存储
**Depends on**: Phase 6
**Requirements**: CLUSTER-01, CLUSTER-02, CLUSTER-03, CLUSTER-04, CLUSTER-05, SEC-01, SEC-02
**Success Criteria** (what must be TRUE):
  1. 用户可以上传 kubeconfig 文件添加 K8s 集群，系统使用 AES-256-GCM 加密存储 kubeconfig 内容
  2. 用户可以为集群设置名称和标签，方便识别
  3. 用户可以测试集群连通性（验证 API Server 可访问）
  4. 用户可以查看已添加的集群列表，支持切换当前操作的集群
  5. 用户可以删除已添加的集群
  6. Kubeconfig 内容在数据库中加密存储（AES-256-GCM）
  7. 用户只能看到自己有权限查看的集群资源（基于 Casbin RBAC）
**Plans**: 5 plans

Plans:
- [x] 07-01-PLAN.md — Backend models, kubeconfig parser, ClusterRegistry
- [x] 07-02-PLAN.md — ClusterService, K8sController, frontend API/store
- [x] 07-03-PLAN.md — ClusterListPage, ClusterFormModal, routes registration
- [x] 07-04-PLAN.md — Gap closure: GetClientset implementation, Test button (gap closure)
- [x] 07-05-PLAN.md — Gap closure: SEC-02 Casbin RBAC for cluster visibility

#### Phase 8: Workload Service Layer
**Goal**: 提供 Workload 操作服务层，支持 Pod/Deployment/Service/ConfigMap 列表和详情
**Depends on**: Phase 7
**Requirements**: OVERVIEW-01, OVERVIEW-02, OVERVIEW-03, WORKLOAD-01, WORKLOAD-02, WORKLOAD-03, WORKLOAD-04, WORKLOAD-05, WORKLOAD-06, WORKLOAD-07, LOGS-01, LOGS-02, LOGS-03
**Success Criteria** (what must be TRUE):
  1. 用户可以查看集群基本信息（API Server 版本、节点数、Namespace 数）
  2. 用户可以查看集群节点概览（节点名称、状态、角色、CPU/内存）
  3. 用户可以查看集群级资源统计（Total Pods、Running/Failed/Pending）
  4. 用户可以按 Namespace 筛选查看 Pod 列表（名称、状态、重启次数、年龄）
  5. 用户可以查看 Pod 详情（容器列表、资源使用、事件、标签注解）
  6. 用户可以查看 Deployment 列表（名称、命名空间、副本数、可用副本数、状态）
  7. 用户可以查看 Deployment 详情（Pod 模板、副本数策略、更新策略）
  8. 用户可以查看 Service 列表（名称、类型、ClusterIP、端口、关联 Pod）
  9. 用户可以查看 ConfigMap/Secret 列表（名称、命名空间、类型、Keys 数量）
  10. 用户可以筛选/搜索 Workload 资源（按名称、标签、Namespace）
  11. 用户可以查看指定 Pod 的容器日志（支持多容器选择）
  12. 用户可以指定时间范围查看历史日志（since seconds 或 since time）
  13. 用户可以实时刷新容器日志（持续 Streaming 或手动刷新）
**Plans**: 2 plans

Plans:
- [x] 08-01-PLAN.md — WorkloadService + types (services/workload_service.go, services/workload_types.go)
- [x] 08-02-PLAN.md — WorkloadController + routes + SSE integration (controllers/workload_controller.go, routes/workload_routes.go, routes/router.go)

#### Phase 9: HPA Management
**Goal**: 提供 HPA 管理功能，支持查看和调整扩缩容配置
**Depends on**: Phase 8
**Requirements**: HPA-01, HPA-02, HPA-03, HPA-04
**Success Criteria** (what must be TRUE):
  1. 用户可以查看集群中所有 HPA 资源列表（名称、命名空间、最小/最大副本数、当前副本数、目标 CPU/内存）
  2. 用户可以查看单个 HPA 的详细信息（关联的 Deployment、扩缩容条件、历史事件）
  3. 用户可以调整 HPA 的最小/最大副本数
  4. 用户可以调整 HPA 的目标 CPU/内存阈值
**Plans**: 2 plans

Plans:
- [x] 09-01-PLAN.md — HPAService + types (services/hpa_service.go, services/hpa_types.go)
- [x] 09-02-PLAN.md — HPAController + routes + router integration (controllers/hpa_controller.go, routes/hpa_routes.go, routes/router.go)

#### Phase 10: Frontend Integration
**Goal**: 前端 UI 集成，提供完整的 K8s 集群管理操作界面
**Depends on**: Phase 9
**Requirements**: (Frontend integration of all v1.2 K8s features)
**Success Criteria** (what must be TRUE):
  1. 用户可以在前端添加/编辑/删除 K8s 集群（上传 kubeconfig）
  2. 用户可以在前端切换当前操作的集群
  3. 用户可以在前端查看集群总览页面（节点、资源统计）
  4. 用户可以在前端查看 Pod/Deployment/Service/ConfigMap 列表和详情
  5. 用户可以在前端查看和搜索/筛选 Workload 资源
  6. 用户可以在前端查看 Pod 容器日志（多容器选择、时间范围、实时刷新）
  7. 用户可以在前端查看/调整 HPA 配置
**Plans**: 4 plans

Plans:
- [x] 10-01-PLAN.md — K8s Infrastructure (store, API, layout, routes)
- [x] 10-02-PLAN.md — Workload List Pages (overview, pods, deployments, services, configmaps, secrets)
- [x] 10-03-PLAN.md — Detail Pages + HPA + LogViewer (pod/deployment detail, HPA detail/edit, LogViewer modal)
- [x] 10-04-PLAN.md — GAP: Wire K8s route placeholders to actual components (App.tsx imports)

**UI hint**: yes

</details>

<details>
<summary>v1.3 用户管理与注册审批 (Phases 11-14) - SHIPPED 2026-04-29</summary>

**Milestone Goal:** 实现用户注册审批流程、24小时JWT会话、角色分配和公告系统

- [x] **Phase 11: Auth Foundation & Data Models** — User status field, refresh token机制, 会话安全 (completed 2026-04-28)
- [x] **Phase 12: User Management Backend** — 注册审批工作流, 角色分配API (completed 2026-04-28)
- [x] **Phase 12.1: User Management Frontend (DECIMAL)** — PendingUsersPage + usePendingUsers hook (completed 2026-04-29)
- [x] **Phase 13: Announcement Backend** — Announcement CRUD, UserAnnouncementRead (completed 2026-04-29)
- [x] **Phase 13.1: Announcement Frontend Integration** — AnnouncementBanner, admin CRUD (completed 2026-04-29)
- [x] **Phase 14: Announcement UI & Operations Menu** — AnnouncementBanner display, Operations menu group (completed 2026-04-29)

**Archive:** `.planning/milestones/v1.3-ROADMAP.md`

</details>

### v1.4 用户管理 UI 改进 (In Progress)

**Milestone Goal:** 完善用户管理界面，增加角色授权功能和审批历史保留

#### Phase 15: Backend API Extension
**Goal**: 提供角色列表和审批历史查询 API
**Depends on**: Phase 14
**Requirements**: ROLE-ASSIGN-02, APPROVAL-HIST-01
**Success Criteria** (what must be TRUE):
  1. 前端可以调用 GET /roles 获取所有角色列表，用于角色授权下拉框
  2. 前端可以调用 GET /users/:id/approval-records 获取指定用户的审批历史记录
  3. 审批历史记录包含操作类型(admin/时间/原因)，关联管理员名称
**Plans**: 1 plan (15-01)

Plans:
- [x] 15-01-PLAN.md — Backend API: GET /roles and GET /users/:id/approval-records

#### Phase 16: Frontend Hooks & Components
**Goal**: 提供用户管理 UI 所需的 hooks 和可复用组件
**Depends on**: Phase 15
**Requirements**: USER-STATUS-01, ROLE-ASSIGN-01, ROLE-ASSIGN-02, APPROVAL-HIST-01
**Success Criteria** (what must be TRUE):
  1. 开发者可以使用 useRoles hook 获取角色列表（缓存策略: staleTime Infinity）
  2. 开发者可以使用 useUsers(status) hook 获取用户列表，支持状态筛选
  3. 开发者可以使用 useApprovalHistory(userId) hook 获取审批记录
  4. 开发者可以使用 useAssignRole mutation hook 进行角色分配
  5. 用户可以在表格行看到彩色状态标签（approved=绿色，rejected=红色，pending=黄色）
  6. 用户可以点击"授权角色"按钮打开角色分配弹窗
  7. 用户可以在侧边抽屉中查看用户的审批历史记录
**Plans**: 3 plans (16-01, 16-02, 16-03)

Plans:
- [x] 16-01-PLAN.md — Hooks: useRoles + useApprovalHistory
- [x] 16-02-PLAN.md — Hooks: useUsers + useAssignRole
- [x] 16-03-PLAN.md — Components: StatusBadge + RoleAssignmentModal + ApprovalHistoryDrawer

**UI hint**: yes

#### Phase 17: User List Page & Routes
**Goal**: 集成完整用户列表页面，替换仅显示待审批用户的页面
**Depends on**: Phase 16
**Requirements**: USER-LIST-01, USER-LIST-02, USER-STATUS-01, ROLE-ASSIGN-01, ROLE-ASSIGN-02, APPROVAL-HIST-01, APPROVAL-HIST-02
**Success Criteria** (what must be TRUE):
  1. 用户可以在导航菜单中访问"用户管理"页面
  2. 用户可以查看所有用户的分页列表（而非仅待审批用户）
  3. 用户可以通过状态标签筛选用户（All / Pending / Approved / Rejected）
  4. 每行用户记录显示彩色状态标签
  5. 每行用户记录有"授权角色"操作按钮
  6. 用户点击"授权角色"可以修改用户角色并提交
  7. 用户可以查看任意用户的审批历史记录（操作类型、管理员、时间、原因）
  8. 审批记录在状态变更后保留，不被删除
**Plans**: 1 plan (17-01)

Plans:
- [x] 17-01-PLAN.md — User list page (UsersPage.tsx) with Tabs + Table, PendingUsersPage redirect, route registration, menu update

**UI hint**: yes

## Progress

| Phase | Milestone | Plans Complete | Status | Completed |
|-------|-----------|----------------|--------|-----------|
| 1. Foundation & Auth | v1.0 | 6/6 | Complete | 2026-04-22 |
| 2. Core Platform & Production | v1.0 | 6/6 | Complete | 2026-04-22 |
| 3. Data Models & Encryption | v1.1 | 4/4 | Complete | 2026-04-23 |
| 4. Service Layer & SSH Client | v1.1 | 2/2 | Complete | 2026-04-23 |
| 5. Execution Engine & WebSocket | v1.1 | 3/3 | Complete | 2026-04-23 |
| 6. Frontend & Integration | v1.1 | 5/5 | Complete | 2026-04-27 |
| 7. Data Models + Kubeconfig | v1.2 | 5/5 | Complete | 2026-04-27 |
| 8. Workload Service Layer | v1.2 | 2/2 | Complete | 2026-04-27 |
| 9. HPA Management | v1.2 | 3/3 | Complete | 2026-04-27 |
| 10. Frontend Integration | v1.2 | 4/4 | Complete | 2026-04-28 |
| 11. Auth Foundation | v1.3 | 4/4 | Complete | 2026-04-28 |
| 12. User Management Backend | v1.3 | 3/3 | Complete | 2026-04-28 |
| 12.1 User Management Frontend | v1.3 | 5/5 | Complete | 2026-04-29 |
| 13. Announcement Backend | v1.3 | 2/2 | Complete | 2026-04-29 |
| 13.1 Announcement Frontend | v1.3 | 2/2 | Complete | 2026-04-29 |
| 14. Announcement UI & Ops Menu | v1.3 | 2/2 | Complete | 2026-04-29 |
| 15. Backend API Extension | v1.4 | 1/1 | Complete | 2026-04-29 |
| 16. Frontend Hooks & Components | v1.4 | 3/3 | Complete    | 2026-04-29 |
| 17. User List Page & Routes | v1.4 | 1/1 | Complete    | 2026-04-29 |

---

*Created: 2026-04-22*
*Last updated: 2026-04-29 - Phase 17 plan created*
