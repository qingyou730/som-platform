# Milestones

## v2.2 前端可拖拽工作流编排器 (In Progress: 2026-05-13)

**Phases:** 4 phases (31-34)

**Goal:** 实现可视化工作流编排器，支持拖拽节点（Shell 脚本、HTTP 请求）到画布，配置节点参数，保存/加载工作流

**Key features:**

- 工作流画布：左侧节点库 + 中间画布 + 右侧配置面板
- 节点类型：Shell 脚本节点、HTTP 请求节点
- 节点连线：串行执行顺序
- 工作流 CRUD：创建/编辑/删除/加载
- 工作流执行：触发执行 + 实时日志（SSE/WebSocket）

**Phase breakdown:**
- Phase 31: 工作流画布与节点
- Phase 32: 工作流 CRUD
- Phase 33: 工作流执行与日志
- Phase 34: 技术实现（选型、数据模型、状态）

---

## v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强 (Shipped: 2026-05-13)

**Phases completed:** 4 phases, 13 plans

**Key accomplishments:**

- K8s 资源详情页 (Deployment/Service/Pod) + optimistic locking + 二次确认删除
- 仪表盘真实数据 (在线用户、活跃角色、监控节点、执行统计) + Redis 缓存
- Prometheus 告警规则 CRUD + PromQL 验证 + ConfigMap 同步
- 执行历史多条件过滤 (时间/状态/脚本/主机) + N+1 修复 + 数据库索引优化

---

## v2.0 全链路错误追踪与结构化日志 (Shipped: 2026-05-09)

**Phases completed:** 4 phases, 10 plans, 23 tasks

**Key accomplishments:**

- 1. Avoided circular dependency between pkg/logger and pkg/errors
- 1. Standard library errors package naming conflict
- [Rule 3 - Blocking Issue] Import cycle resolution
- React ErrorBoundary with inline fallback UI and Axios Toast interceptor for unified Chinese error display
- Status:
- Concurrent GetClusterOverview with per-call 5s timeout, returning partial data + warnings instead of failing entirely
- Controller layer integration of concurrent K8s API partial responses with graceful degradation

---

## v1.5 Kubernetes 菜单栏全面分页 (Shipped: 2026-05-08)

**Phases completed:** 4 phases, 7 plans

**Key accomplishments:**

- Backend pagination infrastructure with continue token support (PaginatedResponse[T])
- All K8s resource List APIs updated with pagination (Deployments, Services, ConfigMaps, Secrets, HPAs)
- useK8sPaginatedList<T> generic React hook for client-side pagination state
- All K8s list pages upgraded from "加载更多" button to Ant Design Table pagination
- showTotal text shows "当前显示 N-M 条，还有 R 条可加载"

**Features:**

- 统一分页 Hook (useK8sPaginatedList)
- 后端游标分页 (continue token)
- 前端标准分页控件

---

## v1.4 Prometheus 配置与监控看板联动 (Completed: 2026-05-06)

**Phases completed:** 3 waves

**Key accomplishments:**

- PrometheusConfig model with GrafanaURL field per environment
- PrometheusConfigService with CRUD operations and GetByEnv for environment-specific configs
- PrometheusConfigController with JWT-protected REST endpoints
- PrometheusConfigModal form with Grafana URL input
- Monitoring dashboard uses configured Prometheus URLs instead of hardcoded values
- Machine selector dropdown to filter metrics by specific instance or view all (average)
- PromQL query panel with BarChart visualization using recharts
- Grafana jump uses configured grafanaUrl per environment
- Fixed URL encoding in Prometheus queries
- Added /monitoring/instances API for machine discovery

**Features:**

- Prometheus 配置管理（多环境 URL + Grafana URL）
- 监控看板使用配置的 Prometheus 查询
- 机器选择器（全部平均 / 指定机器）
- PromQL 自定义查询 + 图表展示
- Grafana 跳转

---

## v1.4 用户管理 UI 改进 (Shipped: 2026-05-06)

**Phases completed:** 3 phases, 5 plans, 10 tasks

**Key accomplishments:**

- GET /roles endpoint with isActive filtering and GET /users/:id/approval-records with admin preload and RBAC authorization
- Two TanStack Query hooks delivered: useRoles for active roles and useApprovalHistory for per-user approval records with proper caching strategies
- Plan:
- Complete user list page with tab filtering (All/Pending/Approved/Rejected), role assignment modal integration, and approval history drawer - accessible via new 用户管理 menu entry

---

## v1.3 用户管理与注册审批 (Shipped: 2026-04-29)

**Phases completed:** 14 phases, 52 plans, 128 tasks

**Key accomplishments:**

- Database migrations for servers/services/alerts tables, Prometheus client for metric queries, and Alertmanager webhook processing
- REST API controllers for monitoring/alert/asset management plus SSE real-time push service
- Frontend monitoring dashboard with metric cards, environment selector, and Grafana integration
- Alert management page with filtering, acknowledge/resolve actions, and real-time SSE updates
- Asset management frontend with ServerTable, ServiceTable, TagManager, and tabbed overview page
- Helm Chart for Kubernetes deployment with health checks, HPA autoscaling, and ConfigMap/Secret configuration management
- AES-256-GCM encryption/decryption package using Go standard library crypto/aes + crypto/cipher, providing authenticated encryption for SSH credential storage
- GORM models for SSH credentials, hosts, and scripts with soft deletes, many-to-many relationships, and validation
- Service layer for SSH credentials, hosts, and scripts with AES-256-GCM encryption and SSH connection testing
- HTTP controllers and JWT-protected routes for SSH credentials, hosts, and scripts with full CRUD and connection testing
- 1. [Rule 3 - Blocking Fix] Fixed sonyflake type name
- SSH executor and Redis queue worker for async script execution with state tracking and admin-only submit/cancel permissions
- Goroutine pool parallel execution with semaphore-based concurrency control (maxConcurrent=5), enabling concurrent SSH script execution across multiple hosts
- WebSocket JWT authentication enforced via token query/header, maxConcurrent wired from config.SSH.MaxConcurrency
- Typed operations API client with credential/host/script/execution functions, WebSocket hook for real-time execution logs, and Operations menu group registered in sidebar
- CredentialsPage with table listing SSH credentials and CredentialModal for add/edit forms supporting password and private key types
- Host list page with table, connection test, and CRUD actions via modal form
- ScriptsPage with table listing scripts and ScriptModal for adding/editing automation scripts with interpreter selection (bash/sh/python3)
- Execution history list, detail page with WebSocket real-time output streaming, and structured per-host output cards
- ClusterService encrypts kubeconfig with AES-256-GCM before DB storage, provides CRUD + connectivity testing
- ClusterRegistry.GetClientset loads from DB and caches clientset; ClusterFormModal has Test button for pre-save kubeconfig validation
- ClusterUser model with ListClustersWithAuth filtering - admin users see all clusters, non-admin users see only granted clusters via ClusterUser mapping
- WorkloadService and response types for Kubernetes workload management with client-go
- WorkloadController, route registration, and main router integration
- HPA service and types for Kubernetes Horizontal Pod Autoscaler management with List/Detail/Update operations
- HPAController and HPA routes created, integrated into router. HPA-01, HPA-02, HPA-03, HPA-04 HTTP layer complete.
- HPA service layer with interface-based mocking using IClusterRegistry interface and fake kubernetes clients
- Plan:
- Workload list pages: ClusterOverview with stats + node table, Pod/Deployment/Service/ConfigMap/Secret list pages with namespace filtering
- K8s detail pages (Pod/Deployment/HPA) with LogViewer SSE modal for container log streaming
- All 10 K8s page components wired to routes, replacing placeholder divs in App.tsx
- User status field with pending/approved/rejected constants, UserApprovalRecord audit trail, RefreshTokenService with Redis storage, and CasbinService cache invalidation
- Complete JWT 24-hour auth with refresh token rotation, httpOnly cookie, and admin force logout
- Fix users table missing status column and add UserApprovalRecord to AutoMigrate
- Implement proper refresh token rotation - revoke old token, generate new token, set new cookie
- User registration approval flow: Status=pending on register, ListPendingUsers/ApproveUser/RejectUser service methods with transaction-based approval records
- Added seedAdminUser function to ensure admin@som.com has admin role on startup
- Pending users approval UI with TanStack Query hooks, table, and approve/reject Modal
- Announcement data models and service layer: GORM Announcement + UserAnnouncementRead with soft delete, AnnouncementService with idempotent MarkAsRead via ON DUPLICATE KEY UPDATE
- 1. [Rule 3 - Blocking] Removed unused services import in announcement_routes.go
- AnnouncementBanner with priority colors and urgent Modal acknowledgment for Dashboard display

---

## v1.2 K8s 集群管理 (Shipped: 2026-04-28)

**Phases completed:** 4 phases, 14 plans, 37 tasks

**Key accomplishments:**

- ClusterService encrypts kubeconfig with AES-256-GCM before DB storage, provides CRUD + connectivity testing
- ClusterRegistry.GetClientset loads from DB and caches clientset; ClusterFormModal has Test button for pre-save kubeconfig validation
- ClusterUser model with ListClustersWithAuth filtering - admin users see all clusters, non-admin users see only granted clusters via ClusterUser mapping
- WorkloadService and response types for Kubernetes workload management with client-go
- WorkloadController, route registration, and main router integration
- HPA service and types for Kubernetes Horizontal Pod Autoscaler management with List/Detail/Update operations
- HPAController and HPA routes created, integrated into router. HPA-01, HPA-02, HPA-03, HPA-04 HTTP layer complete.
- HPA service layer with interface-based mocking using IClusterRegistry interface and fake kubernetes clients
- Plan:
- Workload list pages: ClusterOverview with stats + node table, Pod/Deployment/Service/ConfigMap/Secret list pages with namespace filtering
- K8s detail pages (Pod/Deployment/HPA) with LogViewer SSE modal for container log streaming
- All 10 K8s page components wired to routes, replacing placeholder divs in App.tsx

---

## v1.1 自动化运维触发 (Shipped: 2026-04-27)

**Phases completed:** 4 phases, 15 plans, 43 tasks

**Key accomplishments:**

- AES-256-GCM encryption/decryption package using Go standard library crypto/aes + crypto/cipher, providing authenticated encryption for SSH credential storage
- GORM models for SSH credentials, hosts, and scripts with soft deletes, many-to-many relationships, and validation
- Service layer for SSH credentials, hosts, and scripts with AES-256-GCM encryption and SSH connection testing
- HTTP controllers and JWT-protected routes for SSH credentials, hosts, and scripts with full CRUD and connection testing
- 1. [Rule 3 - Blocking Fix] Fixed sonyflake type name
- SSH executor and Redis queue worker for async script execution with state tracking and admin-only submit/cancel permissions
- Goroutine pool parallel execution with semaphore-based concurrency control (maxConcurrent=5), enabling concurrent SSH script execution across multiple hosts
- WebSocket JWT authentication enforced via token query/header, maxConcurrent wired from config.SSH.MaxConcurrency
- Typed operations API client with credential/host/script/execution functions, WebSocket hook for real-time execution logs, and Operations menu group registered in sidebar
- CredentialsPage with table listing SSH credentials and CredentialModal for add/edit forms supporting password and private key types
- Host list page with table, connection test, and CRUD actions via modal form
- ScriptsPage with table listing scripts and ScriptModal for adding/editing automation scripts with interpreter selection (bash/sh/python3)
- Execution history list, detail page with WebSocket real-time output streaming, and structured per-host output cards

---
