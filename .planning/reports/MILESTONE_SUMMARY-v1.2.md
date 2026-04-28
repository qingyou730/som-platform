# Milestone v1.2 — K8s 集群管理

**Generated:** 2026-04-28
**Purpose:** Team onboarding and project review

---

## 1. Project Overview

SOM-Platform 是公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角的问题，让运维人员在一个平台完成所有运维操作。

**v1.2 Goal:** 多集群 K8s 纳管，提供统一的容器编排可视化管理入口。

**Status:** All 4 phases complete (14/14 plans executed)

---

## 2. Architecture & Technical Decisions

- **client-go Typed Client** — 标准 K8s 资源操作方式，Typed Client 提供编译时类型安全 *(Phase 7-8)*
- **ClusterRegistry 模式** — 多集群 Clientset 集中管理，支持动态添加/删除集群 *(Phase 7)*
- **AES-256-GCM 加密** — Kubeconfig 内容加密存储，SEC-01 合规 *(Phase 7)*
- **统一 WorkloadService** — 所有 K8s 资源（Pod/Deployment/Service/ConfigMap/Secret/Nodes/Namespace）在一个 Service 中 *(Phase 8)*
- **SSE 日志流** — Server-Sent Events 单向推送，比 WebSocket 更适合只读日志场景 *(Phase 8)*
- **Cursor 分页** — `limit` + `continueToken` 支持大数据集，避免 offset 性能问题 *(Phase 8)*
- **Field + Label Selector** — 同时支持两种 K8s 过滤机制 *(Phase 8)*
- **HPA autoscaling/v2 API** — 标准 K8s 扩缩容 API *(Phase 9)*
- **StrategicMergePatchType** — HPA 部分更新（minReplicas/maxReplicas/metrics）*(Phase 9)*
- **ICusterRegistry 接口** — HPAService 接受接口而非具体类型，便于测试 *(Phase 9)*
- **K8sLayout 路由结构** — `/kubernetes/overview`、`/kubernetes/namespaces/:ns/pods` 等嵌套路由 *(Phase 10)*
- **kubernetesStore 状态管理** — `selectedClusterId` + `lastNamespace` 跨页面持久化 *(Phase 10)*
- **DetailPage 3-Tab 布局** — Overview / Events / YAML 三标签页结构 *(Phase 10)*

---

## 3. Phases Delivered

| Phase | Name | Status | One-Liner |
|-------|------|--------|-----------|
| 07 | Data Models + Kubeconfig Foundation | ✓ Complete | ClusterService encrypts kubeconfig with AES-256-GCM, ClusterRegistry manages multi-cluster clientsets, ClusterUser RBAC filtering |
| 08 | Workload Service Layer | ✓ Complete | WorkloadService + WorkloadController with SSE log streaming, cursor pagination, field/label selectors |
| 09 | HPA Management | ✓ Complete | HPA service/controller with List/Detail/Update, StrategicMergePatchType partial updates |
| 10 | Frontend Integration | ✓ Complete | All K8s pages wired: 10 route components, K8sLayout with selectors, LogViewer SSE modal, 3-tab detail pages |

---

## 4. Requirements Coverage

All v1.2 requirements satisfied (26 total):

### CLUSTER — 集群接入管理
- ✅ **CLUSTER-01**: 用户可以上传 kubeconfig 文件添加 K8s 集群
- ✅ **CLUSTER-02**: 用户可以为集群设置名称和标签，方便识别
- ✅ **CLUSTER-03**: 用户可以测试集群连通性（验证 API Server 可访问）
- ✅ **CLUSTER-04**: 用户可以查看已添加的集群列表，支持切换当前操作的集群
- ✅ **CLUSTER-05**: 用户可以删除已添加的集群

### OVERVIEW — 集群总览
- ✅ **OVERVIEW-01**: 用户可以查看集群基本信息（API Server 版本、节点数、Namespace 数）
- ✅ **OVERVIEW-02**: 用户可以查看集群节点概览（节点名称、状态、角色、CPU/内存）
- ✅ **OVERVIEW-03**: 用户可以查看集群级资源统计（Total Pods、Running/Failed/Pending）

### WORKLOAD — Workload 管理
- ✅ **WORKLOAD-01**: 用户可以按 Namespace 筛选查看 Pod 列表（名称、状态、重启次数、年龄）
- ✅ **WORKLOAD-02**: 用户可以查看 Pod 详情（容器列表、资源使用、事件、标签注解）
- ✅ **WORKLOAD-03**: 用户可以查看 Deployment 列表（名称、命名空间、副本数、可用副本数、状态）
- ✅ **WORKLOAD-04**: 用户可以查看 Deployment 详情（Pod 模板、副本数策略、更新策略）
- ✅ **WORKLOAD-05**: 用户可以查看 Service 列表（名称、类型、ClusterIP、端口、关联 Pod）
- ✅ **WORKLOAD-06**: 用户可以查看 ConfigMap/Secret 列表（名称、命名空间、类型、Keys 数量）
- ✅ **WORKLOAD-07**: 用户可以筛选/搜索 Workload 资源（按名称、标签、Namespace）

### LOGS — 容器日志
- ✅ **LOGS-01**: 用户可以查看指定 Pod 的容器日志（支持多容器选择）
- ✅ **LOGS-02**: 用户可以指定时间范围查看历史日志（since seconds 或 since time）
- ✅ **LOGS-03**: 用户可以实时刷新容器日志（持续 Streaming 或手动刷新）

### HPA — HPA 管理
- ✅ **HPA-01**: 用户可以查看集群中所有 HPA 资源列表
- ✅ **HPA-02**: 用户可以查看单个 HPA 的详细信息（关联的 Deployment、扩缩容条件、历史事件）
- ✅ **HPA-03**: 用户可以调整 HPA 的最小/最大副本数
- ✅ **HPA-04**: 用户可以调整 HPA 的目标 CPU/内存阈值

### SEC — 安全
- ✅ **SEC-01**: Kubeconfig 内容在数据库中加密存储（AES-256-GCM）
- ✅ **SEC-02**: 用户只能看到自己有权限查看的集群资源（基于 Casbin RBAC）

---

## 5. Key Decisions Log

| Decision | Phase | Rationale |
|----------|-------|-----------|
| client-go Typed Client | Phase 07-08 | 标准 K8s 资源操作，编译时类型安全 |
| ClusterRegistry 模式 | Phase 07 | 多集群 Clientset 集中缓存，支持动态添加/删除 |
| Kubeconfig AES-256-GCM 加密 | Phase 07 | 敏感凭证加密存储，SEC-01 合规 |
| TestKubeconfig 免 JWT | Phase 07 | 集群保存前测试连通性，无需先登录 |
| IClusterRegistry 接口 | Phase 09 | HPAService 解耦，便于测试 mock |
| StrategicMergePatchType | Phase 09 | K8s 标准部分更新方式 |
| 统一 WorkloadService | Phase 08 | 减少服务数量，所有 workload 资源统一入口 |
| SSE 日志流 | Phase 08 | 单向只读推送比 WebSocket 更简单适合 |
| Cursor 分页 | Phase 08 | 大数据集性能优于 offset 方式 |
| kubernetesStore 持久化 | Phase 10 | 集群/命名空间选择跨页面保持 |

---

## 6. Tech Debt & Deferred Items

**Deferred to v1.3:**

| Item | Description |
|------|-------------|
| TOPO-01 | Workload 拓扑图（Deployment → ReplicaSet → Pod → Service/ConfigMap 关系） |
| HELM-01 | Helm Release 列表（名称、命名空间、版本、状态） |
| HELM-02 | Helm 部署/升级/回滚 |
| YAML-01 | YAML 编辑并应用（含 dry-run 验证） |
| YAML-02 | 应用前预览 YAML diff |

**Known gaps (minor):**
- LogViewer EventSource reconnection timeout 为 3s，生产环境可考虑更长
- HPA 编辑表单校验：minReplicas 1-100, maxReplicas 1-1000, metrics 0-100

**Out of Scope (v1.x):**

| 特性 | 原因 |
|------|------|
| 集群创建/销毁 | IaC 范畴，应使用 Terraform/Ansible |
| Node/PV 深度管理 | 过于底层，非统一运维入口定位 |
| Pod Exec/Terminal | WebSocket 复杂度高，可通过 kubectl 直连 |
| Multi-tenant RBAC | 多租户支持在 v2 中考虑 |
| CRD 管理 | 复杂度高，先支持标准资源 |

---

## 7. Getting Started

**Run the project:**
```bash
# Backend
cd backend && go run cmd/server/main.go

# Frontend
cd frontend && npm run dev

# Kubernetes (Helm)
helm install som-platform ./helm/som-platform -n som-platform --create-namespace
```

**Key directories:**
```
backend/
├── cmd/server/          # Entry point
├── internal/
│   ├── models/          # GORM models (K8sCluster, Credential, Host, Script, Execution)
│   ├── services/        # Business logic (ClusterService, WorkloadService, HPAService, ExecutionService)
│   ├── controllers/     # HTTP handlers
│   ├── routes/          # Gin route definitions
│   └── middleware/      # JWT, RBAC, Audit, CORS
├── pkg/
│   ├── k8s/             # ClusterRegistry, client-go wrappers
│   └── crypto/          # AES-256-GCM encryption

frontend/
├── src/
│   ├── api/             # API clients (kubernetes.ts)
│   ├── components/      # Shared components (LogViewer, StatusBadge)
│   ├── layouts/         # MainLayout, K8sLayout
│   ├── pages/           # Page components by domain
│   │   ├── Kubernetes/  # ClusterOverviewPage, PodListPage, HPAListPage, etc.
│   │   ├── Operations/  # CredentialsPage, HostsPage, ScriptsPage, ExecutionsPage
│   │   └── Monitoring/  # MonitoringDashboard, AlertListPage
│   ├── stores/          # Zustand stores (kubernetesStore)
│   └── hooks/           # Custom hooks (useLogStream)
```

**Tests:**
```bash
# Backend unit tests
cd backend && go test ./...

# Frontend (if configured)
cd frontend && npm test
```

**Where to look first:**
- `backend/cmd/server/main.go` — Application entry point
- `frontend/src/App.tsx` — Route registration
- `.planning/ROADMAP.md` — Full project roadmap

---

## Quick Fixes (Post-Ship)

| Date | Issue | Fix |
|------|-------|-----|
| 2026-04-28 | 侧边栏折叠时内容区白板问题 | MainLayout flex布局修复 + html/body/#root高度100% |

---

## Stats

- **Timeline:** 2026-04-27 → 2026-04-28 (1 day accelerated via GSD)
- **Phases:** 4/4 complete
- **Plans:** 14/14 executed
- **Commits:** 95 (from Phase 07 start to milestone complete)
- **Files changed:** 91 (+17,319 / -81)
- **Contributors:** 陈军翰 (single developer)

---

*v1.2 K8s 集群管理 milestone — SHIPPED 2026-04-28*
