---
phase: 7
slug: data-models-kubeconfig-foundation
status: draft
shadcn_initialized: false
preset: not applicable
created: 2026-04-27
---

# Phase 7 — UI Design Contract

> Visual and interaction contract for Phase 7: Data Models + Kubeconfig Foundation. Backend-focused phase delivering K8sCluster models, ClusterRegistry, and encryption. Frontend delivers cluster management UI and cluster selector for K8s pages.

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
| sm | 8px | Compact element spacing |
| md | 16px | Default element spacing, table cell padding |
| lg | 24px | Section padding, modal body |
| xl | 32px | Page header spacing |
| 2xl | 48px | Page-level section breaks |

**Source:** 8-point grid standard. Matches existing frontend patterns (p-6 = 24px page padding, gap-4 = 16px).

---

## Typography

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 14px | 400 | 1.5 |
| Label | 14px | 500 | 1.4 |
| Heading | 20px | 600 | 1.2 |
| Page Title | 24px | 600 | 1.2 |

**Source:** Matches existing `text-2xl font-semibold` (24px/600) page titles and `text-sm` (14px) labels from existing pages.

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | #f5f5f5 (gray-100) | Page background |
| Secondary (30%) | #ffffff | Cards, table backgrounds, modals |
| Accent (10%) | #1677ff (Ant Design blue) | Primary buttons, selected states, links |
| Destructive | #ff4d4f (Ant Design red) | Delete actions, error states |
| Success/Online | #52c41a (Ant Design green) | Online cluster status |
| Warning/Offline | #faad14 (Ant Design gold) | Offline cluster status |

**Source:** Ant Design v5 default color palette. Accent reserved for: primary CTA buttons, selected cluster dropdown item, form focus states.

---

## Copywriting Contract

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
| Connect test success | 连接成功 |
| Connect test failure | 连接失败: {error message} |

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

---

### 2. ClusterTable (List Page)

**Purpose:** Display cluster list with status, name, labels, API server.

| Column | Width | Content |
|--------|-------|---------|
| 名称 | 160px | Cluster display name |
| 标签 | 200px | Tag list (colored badges) |
| API Server | 240px | API server URL (truncated) |
| 状态 | 80px | Online (green) / Offline (gray) badge |
| 操作 | 120px | Edit / Delete buttons |

**Source:** Mirrors existing `CredentialsPage.tsx` table pattern (Table, Tag, Space, Button).

---

### 3. ClusterFormModal (Add/Edit)

**Purpose:** Add or edit cluster - paste kubeconfig, set name and labels.

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| 集群名称 | Input | Yes | 1-64 chars |
| 标签 | Tag input | No | key=value format |
| Kubeconfig | TextArea | Yes | Valid YAML content |

**Layout:** 520px width modal, vertical form layout, vertical spacing md between fields.

**Behavior:**
- On paste/change of kubeconfig, parse and show preview (cluster name, server URL)
- Connectivity test button triggers immediately on add
- Test result shown inline (green checkmark or red X with message)
- Test failure allows save with offline status

**Source:** Mirrors `CredentialModal.tsx` pattern (Modal + Form + Input.TextArea).

---

### 4. ConnectivityTestButton

**Purpose:** Re-test cluster connectivity on demand.

| State | Visual |
|-------|--------|
| Idle | "测试连接" text button |
| Testing | Spinner + "测试中..." |
| Success | Green checkmark + "在线" |
| Failed | Red X + "已离线" + error message tooltip |

---

## Layout Patterns

### Cluster List Page Layout

```
[Page Header: 标题 + 添加按钮]
[Cluster Table]
[Pagination: 共 X 条, ...]
```

Page uses `className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]"`.

### K8s Page Layout (with cluster selector)

```
[Page Header: 标题 + ClusterSelector]
[Content Area]
```

ClusterSelector is positioned right of page title, inline with header row.

---

## Interaction Flows

### Flow: Add Cluster

1. User clicks 添加集群
2. Modal opens with empty form
3. User pastes kubeconfig YAML
4. System parses and shows preview (cluster context name)
5. User sets display name and optional labels
6. User clicks 测试连接
7. System shows result (success/failure)
8. User clicks 确定 to save
9. If test failed: cluster saved with offline status
10. Modal closes, table refreshes

### Flow: Switch Cluster

1. User on any K8s page sees current cluster in header selector
2. User clicks dropdown
3. Dropdown shows all clusters (name + status badge)
4. User selects different cluster
5. Page refreshes data for new cluster
6. Selection persisted to localStorage

### Flow: Delete Cluster

1. User clicks 删除 on cluster row
2. Confirmation modal appears
3. User types cluster name to confirm
4. User clicks 删除
5. System deletes and refreshes table

---

## API Design (Frontend)

**Endpoints consumed by frontend:**

| Method | Path | Purpose |
|--------|------|---------|
| GET | /api/v1/clusters | List all clusters |
| POST | /api/v1/clusters | Create cluster (paste kubeconfig) |
| PUT | /api/v1/clusters/:id | Update cluster (name, labels) |
| DELETE | /api/v1/clategories/:id | Delete cluster |
| POST | /api/v1/clusters/:id/test | Test connectivity |
| GET | /api/v1/clusters/:id/status | Get cluster status |

**Field naming:** camelCase (per project convention).

---

## State Management

- **Cluster list:** TanStack Query `useQuery(['clusters'])` + `useMutation()`
- **Current cluster selection:** Zustand store or localStorage per route
- **Form state:** Ant Design `Form.useForm()` within modal

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none | not applicable |

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS

**Approval:** pending
