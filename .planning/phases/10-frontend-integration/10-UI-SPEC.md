---
phase: 10
slug: frontend-integration
status: draft
shadcn_initialized: false
preset: not applicable
created: "2026-04-27"
---

# Phase 10 - UI Design Contract

> Visual and interaction contract for Phase 10: Frontend Integration. Connects all v1.2 K8s features to the React frontend. Completes deferred UI decisions from Phase 8.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (Ant Design v5) |
| Preset | not applicable |
| Component library | Ant Design v5 |
| Icon library | @ant-design/icons |
| Font | System stack (-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif) |

**Source:** Project uses Ant Design v5 per CLAUDE.md tech stack. No shadcn components.json present.

---

## Spacing Scale

Declared values (multiples of 4):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon gaps, inline padding |
| sm | 8px | Compact element spacing, tag gaps |
| md | 16px | Default element spacing, table cell padding, form item gap |
| lg | 24px | Section padding, card padding, modal body |
| xl | 32px | Page header spacing |
| 2xl | 48px | Page-level section breaks |
| 3xl | 64px | Major page-level spacing |

**Source:** 8-point grid established in Phase 7. All values must be multiples of 4.

---

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 14px | 400 | 1.5 |
| Label | 14px | 500 | 1.4 |
| Heading | 20px | 600 | 1.2 |
| Page Title | 24px | 600 | 1.2 |

**Source:** Matches existing `text-2xl font-semibold` (24px/600) page titles and `text-sm` (14px) labels from Phase 7 ClusterListPage.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | #f5f5f5 (gray-100) | Page background |
| Secondary (30%) | #ffffff | Cards, table backgrounds, modals |
| Accent (10%) | #1677ff (Ant Design blue) | Primary buttons, selected states, links |
| Destructive | #ff4d4f (Ant Design red) | Delete actions, error states |

### K8s Resource Status Colors

| Status | Color | Usage |
|--------|-------|-------|
| Running / Healthy | #52c41a (green) | Pod Running, Deployment Available |
| Pending / Warning | #faad14 (gold) | Pod Pending, Container Creating |
| Failed / Error | #ff4d4f (red) | Pod Failed, Error conditions |
| Succeeded | #1677ff (blue) | Pod Succeeded |
| Unknown | #d9d9d9 (gray) | Pod Unknown, Node Unknown |

**Source:** Ant Design semantic colors. Accent reserved for: primary CTA buttons, selected cluster item, form focus states, active nav items.

---

## Copywriting Contract

### Global K8s Copywriting

| Element | Copy |
|---------|------|
| Primary CTA | 添加集群 |
| Page title | 集群管理 |
| Empty state heading | 暂无集群 |
| Empty state body | 点击上方按钮添加您的第一个 Kubernetes 集群 |
| Error state | 加载失败，请重试 |
| Offline status | 已离线 |
| Online status | 在线 |
| Destructive confirmation | 确认删除集群: 删除集群 "{name}" 将断开平台与该集群的连接，此操作不可撤销。 |

### Cluster Overview Page

| Element | Copy |
|---------|------|
| Page title | 集群总览 |
| Stat card labels | 节点数, Pods 总数, Namespaces, 运行中, 已失败, 等待中 |
| Section title | 节点概览 |
| Column headers | 名称, 状态, 角色, CPU, 内存, 年龄 |
| Empty state heading | 暂无节点数据 |
| Empty state body | 当前集群暂无节点或无法获取节点信息 |

### Pod List Page

| Element | Copy |
|---------|------|
| Page title | Pods |
| Column headers | 名称, 状态, 重启次数, 年龄 |
| Empty state heading | 暂无 Pods |
| Empty state body | 当前 Namespace 下暂无 Pods |

### Pod Detail Page

| Element | Copy |
|---------|------|
| Page title | Pod 详情 |
| Section titles | 容器, 资源使用, 事件, 标签, 注解 |
| Column headers | 名称, 镜像, 状态, 资源限制 |

### Deployment List Page

| Element | Copy |
|---------|------|
| Page title | Deployments |
| Column headers | 名称, Namespace, 副本数, 可用副本, 状态, 年龄 |

### Deployment Detail Page

| Element | Copy |
|---------|------|
| Page title | Deployment 详情 |
| Section titles | Pod 模板, 副本数策略, 更新策略, 标签, 注解 |

### Service List Page

| Element | Copy |
|---------|------|
| Page title | Services |
| Column headers | 名称, 类型, ClusterIP, 端口, 关联 Pod |

### ConfigMap/Secret List Page

| Element | Copy |
|---------|------|
| Page title | ConfigMaps / Secrets |
| Column headers | 名称, 类型, Keys 数量, 年龄 |

### Log Viewer

| Element | Copy |
|---------|------|
| Modal title | 容器日志 |
| Container selector label | 容器 |
| Time range label | 时间范围 |
| Time range options | 最近 15 分钟, 最近 1 小时, 最近 6 小时, 最近 24 小时, 自定义 |
| Tail lines label | 尾行数 |
| Stream toggle | 实时刷新 |
| Empty state | 暂无日志 |
| Loading state | 加载中... |

### HPA List Page

| Element | Copy |
|---------|------|
| Page title | 弹性伸缩 |
| Column headers | 名称, Namespace, 最小副本, 最大副本, 当前副本, 目标 CPU, 目标内存, 状态 |
| Empty state heading | 暂无 HPA |
| Empty state body | 当前集群暂无 HPA 资源 |

### HPA Detail Page

| Element | Copy |
|---------|------|
| Page title | HPA 详情 |
| Edit button | 编辑 |
| Save button | 保存 |
| Cancel button | 取消 |
| Field labels | 最小副本数, 最大副本数, 目标 CPU (%), 目标内存 (%) |
| Section titles | 关联 Deployment, 扩缩容条件, 历史事件 |

### Namespace Selector

| Element | Copy |
|---------|------|
| Default option | 全部命名空间 |
| Dropdown placeholder | 选择命名空间 |

---

## Component Inventory

### 1. ClusterSelector (Dropdown)

**Purpose:** K8s page header - switch current cluster for all K8s operations.

| State | Visual |
|-------|--------|
| Default | Blue outlined dropdown, chevron-down icon |
| Open | Blue border, dropdown menu visible |
| Selected item | Blue text, checkmark icon |
| Loading | Spinner icon in trigger |

**Props:** `clusters: Cluster[]`, `selected: string`, `onChange: (id: string) => void`, `loading?: boolean`

**Behavior:** Persists selection to localStorage per page route. Shows cluster name + labels as badge.

**Source:** Phase 7 ClusterSelector - to be reused across all K8s pages.

---

### 2. NamespaceSelector (Dropdown)

**Purpose:** Filter workload resources by namespace.

| State | Visual |
|-------|--------|
| Default | Outlined dropdown with "全部命名空间" placeholder |
| Open | Dropdown with namespace list |
| Selected | Blue text when non-default selected |

**Props:** `namespaces: string[]`, `selected: string`, `onChange: (ns: string) => void`, `loading?: boolean`

**Behavior:** Cascades from ClusterSelector. When cluster changes, namespace resets to "全部命名空间".

---

### 3. ResourceTable (Generic Table)

**Purpose:** Reusable table pattern for Pod/Deployment/Service/ConfigMap lists.

**Props:** `columns`, `data`, `loading`, `pagination`, `emptyText`

**Standard columns pattern:**

| Column | Width | Content |
|--------|-------|---------|
| 名称 | 200px | Resource name (link to detail) |
| Namespace | 120px | Namespace name (hidden in namespace-scoped pages) |
| 状态 | 100px | Status badge |
| 操作 | 100px | Action buttons (view, delete) |

**Status Badge Mapping:**

| K8s Phase | Badge Color | Badge Text |
|-----------|-------------|------------|
| Running | green | 运行中 |
| Pending | gold | 等待中 |
| Succeeded | blue | 已完成 |
| Failed | red | 已失败 |
| Unknown | default | 未知 |

---

### 4. PodDetailCard

**Purpose:** Display pod details with containers, events, labels.

| Section | Content |
|---------|---------|
| Header | Pod name + status badge |
| Containers | Table: 名称, 镜像, 状态, 资源限制 |
| Events | List: 时间, 类型, 原因, 消息 |
| Labels | Tag list |
| Annotations | Key-value list (collapsible) |

---

### 5. DeploymentDetailCard

**Purpose:** Display deployment details with replica策略.

| Section | Content |
|---------|---------|
| Header | Deployment name + status |
| Replicas | Desired/Available/Updated/Unavailable counts |
| Pod Template | YAML/table view of pod spec |
| Strategy | RollingUpdate or Recreate |
| Conditions | Available, Progressing, ReplicaFailure |

---

### 6. HPADetailCard

**Purpose:** Display and edit HPA configuration.

| Section | Content |
|---------|---------|
| Header | HPA name + current replicas |
| Scale Bounds | Min replicas, Max replicas (editable) |
| Metrics | CPU target %, Memory target % (editable) |
| Conditions | AbleToScale, ScalingActive, ScalingLimited |
| Events | Scale up/down events with timestamps |

**Edit Mode:**

| Field | Control Type | Validation |
|-------|--------------|------------|
| 最小副本数 | InputNumber | 1-100 |
| 最大副本数 | InputNumber | 1-1000, >= min |
| 目标 CPU (%) | InputNumber | 0-100 |
| 目标内存 (%) | InputNumber | 0-100 |

---

### 7. LogViewer (Modal)

**Purpose:** Stream and display container logs.

| Control | Type | Options |
|---------|------|---------|
| Container selector | Select | List of containers in pod |
| Time range | Select | 15m, 1h, 6h, 24h, custom |
| Tail lines | InputNumber | Default 100, max 1000 |
| Stream toggle | Switch | On/Off for real-time streaming |

**Log Display:**

| Aspect | Implementation |
|--------|----------------|
| Format | Monospace font, pre-wrap |
| Timestamps | Gray text, left-aligned |
| stdout | Default color |
| stderr | Red color |
| Auto-scroll | On by default, pause on scroll up |
| Copy button | Copy all logs to clipboard |

---

### 8. ResourceDetailPage Layout

**Purpose:** Standard layout for Pod/Deployment/HPA detail pages.

```
[Page Header: Title + ClusterSelector + NamespaceSelector + Back button]
[Summary Card: Key stats in 4-column grid]
[Tabs: Overview | Events | YAML]
[Tab Content: Resource-specific details]
```

---

### 9. StatusBadge

**Purpose:** Consistent status display across all K8s resources.

| Props | Type |
|-------|------|
| status | 'running' \| 'pending' \| 'succeeded' \| 'failed' \| 'unknown' \| 'online' \| 'offline' |
| size | 'small' \| 'default' |

**Mapping:**

| Status | Color | Text |
|--------|-------|------|
| running, online | green | 运行中 / 在线 |
| pending | gold | 等待中 |
| succeeded | blue | 已完成 |
| failed, offline | red | 已失败 / 已离线 |
| unknown | default | 未知 |

---

## Layout Patterns

### K8s Page Layout (with cluster selector)

```
[Page Header: Title + ClusterSelector + action buttons]
[Namespace Selector: horizontal filter bar]
[Content Area: Table or Card grid]
[Pagination: 共 X 条, ...]
```

**Spacing:** Page header `mb-6`, namespace bar `mb-4`, content area `p-0`.

### Detail Page Layout

```
[Page Header: Breadcrumb + Title + Actions]
[Summary Section: 4-column stat cards]
[Detail Section: Card with tabs]
```

### Log Viewer Modal

```
[Modal Header: Pod name + Container selector]
[Controls: Time range + Tail lines + Stream toggle]
[Log Content: Scrollable pre-formatted text area]
[Footer: Close + Copy buttons]
```

**Modal Size:** 900px width, 70vh height.

---

## Interaction Flows

### Flow: View Pod Logs

1. User navigates to Pod list or detail page
2. User clicks "查看日志" on a pod row
3. Log viewer modal opens with default container selected
4. System fetches last 100 lines of logs via SSE
5. User can:
   - Switch container via dropdown
   - Change time range (triggers refetch)
   - Toggle real-time streaming (SSE connection stays open)
   - Copy logs to clipboard
6. User closes modal (SSE connection closed)

### Flow: Edit HPA

1. User navigates to HPA list
2. User clicks HPA row to view detail
3. User clicks "编辑" button
4. Form fields become editable
5. User modifies min/max replicas or metrics
6. User clicks "保存"
7. System sends PATCH request
8. Success: show message, refresh data
9. Failure: show error, keep form open

### Flow: Switch Cluster

1. User on any K8s page sees current cluster in header selector
2. User clicks dropdown
3. Dropdown shows all clusters (name + status badge)
4. User selects different cluster
5. Current namespace resets to "全部命名空间"
6. Page data refreshes for new cluster
7. Selection persisted to localStorage

### Flow: Filter by Namespace

1. User on workload list page sees namespace selector
2. User selects specific namespace
3. URL query param updates (namespace=xxx)
4. Table data refreshes for selected namespace
5. User can share URL with namespace filter

---

## API Design (Frontend)

**Endpoints consumed by Phase 10 frontend:**

### Cluster Routes (Phase 7)

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/v1/clusters | List all clusters |
| POST | /api/v1/clusters | Create cluster |
| PUT | /api/v1/clusters/:id | Update cluster |
| DELETE | /api/v1/clusters/:id | Delete cluster |
| POST | /api/v1/clusters/:id/test | Test connectivity |
| GET | /api/v1/clusters/:id/status | Get cluster status |

### Workload Routes (Phase 8)

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/v1/k8s/clusters/:cluster_id/overview | Cluster info, node count, pod stats |
| GET | /api/v1/k8s/clusters/:cluster_id/nodes | Node list with CPU/memory |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces | Namespace list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods | Pod list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod | Pod detail |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments | Deployment list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment | Deployment detail |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/services | Service list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/configmaps | ConfigMap list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/secrets | Secret list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod/logs/stream | SSE log stream |

### HPA Routes (Phase 9)

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/v1/k8s/clusters/:cluster_id/hpas | HPA list |
| GET | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name | HPA detail |
| PATCH | /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name | Update HPA |

### Query Parameters

| Param | Type | Description |
|-------|------|-------------|
| namespace | string | Filter by namespace (optional for cluster-level) |
| limit | int | Page size (default 20) |
| continue | string | Cursor token for next page |
| fieldSelector | string | K8s field selector |
| labelSelector | string | K8s label selector |

### Log Streaming Parameters

| Param | Type | Description |
|-------|------|-------------|
| container | string | Container name |
| sinceSeconds | int | Historical logs within N seconds |
| sinceTime | string | Historical logs since RFC3339 timestamp |
| tailLines | int | Last N lines (default 100) |

---

## State Management

- **Cluster list:** TanStack Query `useQuery(['clusters'])` + `useMutation()`
- **Current cluster selection:** Zustand store `useK8sStore()` with localStorage persistence
- **Namespace list:** `useQuery(['namespaces', clusterId])` - fetched when cluster selected
- **Workload data:** `useQuery(['pods', clusterId, namespace])` - per-resource queries
- **HPA data:** `useQuery(['hpas', clusterId, namespace])` + `useMutation()` for updates
- **Form state:** Ant Design `Form.useForm()` within modals
- **Log streaming:** Custom hook `useLogStream(pod, container, options)` returning SSE events

---

## Routing Structure

```
/kubernetes                          -> ClusterListPage
/kubernetes/overview                 -> ClusterOverviewPage
/kubernetes/namespaces/:namespace/pods -> PodListPage
/kubernetes/namespaces/:namespace/pods/:pod -> PodDetailPage
/kubernetes/namespaces/:namespace/deployments -> DeploymentListPage
/kubernetes/namespaces/:namespace/deployments/:name -> DeploymentDetailPage
/kubernetes/namespaces/:namespace/services -> ServiceListPage
/kubernetes/namespaces/:namespace/configmaps -> ConfigMapListPage
/kubernetes/namespaces/:namespace/secrets -> SecretListPage
/kubernetes/hpa -> HPAListPage
/kubernetes/namespaces/:namespace/hpa/:name -> HPADetailPage
```

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none | not applicable - no shadcn used |
| third-party | none | none |

**Note:** Phase 10 frontend uses existing Ant Design v5 components. No new UI libraries or npm packages required beyond what was already in the frontend dependency tree from earlier phases.

---

## Upstream Pre-population

| Source | Decisions Used |
|--------|---------------|
| 07-UI-SPEC.md | Design system (Ant Design v5, 8-point grid, typography, colors, ClusterSelector) |
| 08-UI-SPEC.md | Deferred UI decisions: spacing, typography, color, copywriting, component inventory, layout patterns |
| 08-RESEARCH.md | API endpoints, response formats, SSE log format, query params |
| 09-UI-SPEC.md | HPA detail card, edit form, status colors |
| components.json | not present - Ant Design + TailwindCSS established |
| User input | not required - all decisions pre-populated from upstream |

---

## Deferred Items Completed

This Phase 10 UI-SPEC completes all items deferred from Phase 8:

- [x] Spacing scale (8-point grid) - documented in Spacing Scale section
- [x] Typography scale (font sizes, weights) - documented in Typography section
- [x] Color contract (60/30/10 split, accent usage, K8s status colors) - documented in Color section
- [x] Copywriting (CTA labels, empty states, error messages) - documented in Copywriting Contract section
- [x] Component inventory (tables, cards, modals, tags, badges) - documented in Component Inventory section
- [x] Layout patterns (page structure, detail page, log viewer) - documented in Layout Patterns section
- [x] K8s resource status color mapping - documented in Color section
- [x] Pagination UI (limit selector, continue token display) - documented in ResourceTable component
- [x] Log viewer UI (streaming display, auto-scroll) - documented in LogViewer component
- [x] Namespace selector (dropdown, filter) - documented in NamespaceSelector component
- [x] Cluster selector (existing from Phase 7, reused) - documented in ClusterSelector component

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
