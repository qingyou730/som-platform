# Feature Landscape: K8s List Pagination

**Domain:** Kubernetes resource list pagination
**Researched:** 2026-05-07
**Confidence:** HIGH (based on client-go API patterns + existing codebase patterns)

> Note: External web search was unavailable at research time. Findings are based on established Kubernetes API patterns and existing codebase conventions.

## Executive Summary

K8s list APIs use **cursor-based pagination** (`limit` + `continue` token), fundamentally different from the offset-based pagination (`page` + `pageSize`) used for SQL-backed resources. This project already implements cursor pagination for Pods correctly, but Deployments, Services, ConfigMaps, Secrets, and HPA have no pagination and return all items.

For UI, two patterns exist:
1. **"Load more" button** - Uses `continue` token, shows remaining count
2. **Standard page navigation** - Shows page numbers, requires total count estimation

## Kubernetes API Pagination Fundamentals

### How K8s Pagination Works

The Kubernetes API uses **cursor-based pagination** via the `limit` and `continue` parameters in `metav1.ListOptions`:

```go
type ListOptions struct {
    Limit int64  // Maximum number of items to return
    Continue string  // Opaque token for next page
}
```

**Response contains:**
```go
type PodListResponse struct {
    Items []PodResponse
    Continue string  // Token for next page, empty if no more
    RemainingItemCount *int64  // Items remaining after this page
}
```

### Key Characteristics

| Aspect | Behavior | Implication |
|--------|----------|-------------|
| Total count | NOT returned | UI cannot show "Page X of Y" |
| Continue token | Opaque, server-managed | Cannot construct manually, must pass through |
| Limit behavior | Server may return fewer items | Never assume exact page size |
| Remaining count | May be `nil` or estimate | Display "X remaining" not exact |
| Filtering | FieldSelector + LabelSelector | Works with pagination |

### Default Page Sizes

| Resource Type | Typical Default | Server Max |
|---------------|-----------------|------------|
| Pods | 20 | 500 |
| Deployments | 20 | 500 |
| Services | 20 | 500 |
| ConfigMaps | 20 | 500 |
| Secrets | 20 | 500 |
| HPA | 20 | 500 |

---

## Table Stakes Features

Features users expect in any production K8s dashboard.

### 1. Pagination Controls

| Feature | Pattern | Complexity | Notes |
|---------|---------|------------|-------|
| Page size selector | Dropdown: 10/20/50/100 | Low | Ant Design `Table` pagination `pageSizeOptions` |
| "Load more" button | Button enabled when `continue` exists | Low | PodListPage already uses this pattern |
| Remaining count display | "X items remaining" from `remainingItemCount` | Low | Optional, improves UX |
| Page number navigation | "Page 1, 2, 3..." for offset-style | Medium | Requires total estimation |

**Recommendation:** Use "Load more" pattern for K8s resources (simpler, matches API semantics)

### 2. API Parameters

| Parameter | Type | Default | Notes |
|-----------|------|---------|-------|
| `limit` | int | 20 | Max items per request |
| `continue` | string | "" | Opaque pagination token |
| `fieldSelector` | string | "" | Filter by field (e.g., `metadata.name=web-frontend`) |
| `labelSelector` | string | "" | Filter by label (e.g., `app=web,version=v2`) |

**Backend Implementation:**
```go
// Service layer (WorkloadService)
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*DeploymentListResponse, error) {
    if limit <= 0 {
        limit = 20
    }
    opts := &metav1.ListOptions{
        Limit: int64(limit),
    }
    if continueToken != "" {
        opts.Continue = continueToken
    }
    // ... fieldSelector, labelSelector
}
```

### 3. Response Format

For cursor-based pagination, response must include:
```go
type DeploymentListResponse struct {
    Items []DeploymentResponse
    Continue string `json:"continue,omitempty"`
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}
```

---

## Differentiators

Features that exceed expectations but are not required.

### 4. Server-Side Total Estimation

| Aspect | Implementation | Complexity |
|--------|----------------|------------|
| Estimate total from remaining | `total = currentCount + remainingItemCount` | Low |
| Show approximate total | "About X items" not exact count | Low |
| Cache totals | Refresh on page load, not live | Medium |

**Verdict:** Low value for K8s resources where namespaces limit item counts. Skip for MVP.

### 5. Infinite Scroll

| Aspect | Implementation | Complexity |
|--------|----------------|------------|
| Auto-load next page on scroll | Intersection Observer API | High |
| Virtual scrolling | react-window for large lists | High |

**Verdict:** Overkill for 50-200 user scale. "Load more" button is sufficient.

---

## Anti-Features

Features explicitly NOT building.

| Anti-Feature | Why Avoid | Instead |
|-------------|-----------|---------|
| Offset-based pagination (`page` + `pageSize`) | Requires fetching ALL items server-side to compute offset | Use cursor-based `limit` + `continue` |
| Total exact count | K8s API doesn't provide it | Show approximate or remaining count |
| Client-side pagination | Loading all data then slicing in JS | Load only needed pages |
| Infinite scroll without limit | Memory exhaustion on large namespaces | Keep "Load more" with limit |

---

## Feature Dependencies

```
K8s List Pagination
├── Backend: WorkloadService.ListXxx() add limit/continue parameters
├── Backend: Controllers accept ?limit= and ?continue= query params
├── Backend: Response types include continue + remainingItemCount
├── Frontend: Update k8sApi.listXxx() to accept limit/continue
├── Frontend: Update Table pagination prop based on continue token
└── Frontend: HPA list page - same pattern
```

---

## MVP Recommendation

**Priority Order:**
1. **Backend: Add pagination to ListDeployments, ListServices, ListConfigMaps, ListSecrets** - Add `limit` and `continue` parameters following existing Pod pattern
2. **Frontend: Update Table components** - Replace `pagination={false}` with proper pagination using `remainingItemCount` and "Load more" button
3. **HPA: Check and apply same pattern** - Verify HPA list has pagination, add if missing

**Implementation Pattern:**

```go
// Backend: WorkloadService
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*DeploymentListResponse, error) {
    // ... existing logic ...
    opts := &metav1.ListOptions{
        Limit: int64(limit),
    }
    if continueToken != "" {
        opts.Continue = continueToken
    }
    // ... rest of implementation
    
    return &DeploymentListResponse{
        Items: items,
        Continue: deploys.ListMeta.Continue,
        RemainingItemCount: deploys.ListMeta.RemainingItemCount,
    }, nil
}
```

```tsx
// Frontend: DeploymentListPage
const { data, isLoading, fetchNextPage, hasNextPage } = useQuery({
    queryKey: ['deployments', selectedClusterId, selectedNamespace, continueToken, labelSelector],
    queryFn: () => k8sApi.listDeployments(selectedClusterId!, selectedNamespace, {
        limit: PAGE_SIZE,
        continueToken,
        labelSelector: labelSelector || undefined,
    }),
    enabled: !!selectedClusterId,
});

// In Table:
<Table
    pagination={{
        pageSize: PAGE_SIZE,
        total: data?.remainingItemCount ? data.items.length + data.remainingItemCount : undefined,
        // OR simpler: hide total, just show continue-based pagination
    }}
/>

// Load more button:
{data?.continue && (
    <Button onClick={() => setContinueToken(data.continue)} loading={isLoading}>
        Load more ({data.remainingItemCount} remaining)
    </Button>
)}
```

---

## Existing Patterns Reference

| Resource | Current Backend | Current Frontend | Action |
|----------|-----------------|------------------|--------|
| Pods | `ListPods(clusterID, ns, limit, continueToken, ...)` | "Load more" button | Already correct |
| Deployments | `ListDeployments(clusterID, ns, fieldSelector, labelSelector)` | `pagination={false}` | Add limit/continue |
| Services | `ListServices(clusterID, ns, fieldSelector, labelSelector)` | `pagination={false}` | Add limit/continue |
| ConfigMaps | `ListConfigMaps(clusterID, ns, fieldSelector, labelSelector)` | `pagination={false}` | Add limit/continue |
| Secrets | `ListSecrets(clusterID, ns, fieldSelector, labelSelector)` | `pagination={false}` | Add limit/continue |
| HPA | Need to check | Need to check | Verify/add pagination |

---

## Sources

- Kubernetes API Concepts: https://kubernetes.io/docs/reference/using-api/api-concepts/#retrieving-large-results-sets
- client-go ListOptions: https://pkg.go.dev/k8s.io/apimachinery/pkg/apis/meta/v1#ListOptions
- Existing Pod pagination pattern in `services/workload_service.go` lines 163-248
- Existing frontend pattern in `frontend/src/pages/Kubernetes/PodListPage.tsx`
- Ant Design Table pagination: https://ant.design/components/table#pagination

---

*Feature research for: K8s List Pagination v1.5*
*Researched: 2026-05-07*
