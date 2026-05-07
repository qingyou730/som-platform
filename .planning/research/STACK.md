# Technology Stack: K8s List Pagination

**Project:** SOM-Platform v1.5
**Researched:** 2026-05-07
**Mode:** Stack Addition Research
**Confidence:** HIGH (based on existing codebase patterns and K8s API knowledge)

---

## Executive Summary

Adding pagination to K8s list pages requires changes to both backend (Gin controllers + WorkloadService) and frontend (Ant Design Table). No new Go dependencies are needed -- client-go already supports cursor-based pagination via `Limit` and `Continue` tokens. The frontend needs to adapt Ant Design Table's standard pagination controls to work with K8s cursor-based pagination.

---

## 1. Backend Changes

### 1.1 No New Dependencies Required

**Rationale:** client-go's `metav1.ListOptions` natively supports pagination via `Limit` and `Continue` fields. The K8s API server handles pagination internally. All K8s typed clients (AppsV1().Deployments(), CoreV1().Services(), etc.) accept these options.

Existing imports already in use:
```go
metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
```

### 1.2 Pagination Parameters

All K8s list endpoints should accept these query parameters:

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | int | 20 | Maximum items per page |
| `continue` | string | "" | Opaque pagination token from previous response |

**Note:** Unlike traditional offset-based pagination, K8s uses cursor-based pagination. There is no `offset` parameter -- you can only move forward via the `continue` token.

### 1.3 Response Structure for Paginated Lists

Current response types need to include pagination metadata. Create unified paginated response wrapper:

```go
// PaginatedResponse wraps list responses with pagination info
type PaginatedResponse struct {
    Items     interface{} `json:"items"`
    Total     int64       `json:"total"`      // Estimated total from RemainingItemCount
    Continue  string      `json:"continue"`   // Opaque token for next page
    Remaining *int64      `json:"remaining"`  // Remaining items (from API server)
}
```

**Existing pattern:** `PodListResponse` already has `Continue` and `Remaining` fields (lines 64-68 in workload_types.go). Other response types need to follow the same pattern.

### 1.4 Required Backend Modifications

| Resource | Current State | Change Required |
|----------|--------------|-----------------|
| Pod | Has `limit`+`continue` params | Already paginated, upgrade frontend UI |
| Deployment | No pagination params | Add `limit`+`continue` to ListDeployments |
| Service | No pagination params | Add `limit`+`continue` to ListServices |
| ConfigMap | No pagination params | Add `limit`+`continue` to ListConfigMaps |
| Secret | No pagination params | Add `limit`+`continue` to ListSecrets |
| HPA | Verify HPAController | Add pagination if missing |

### 1.5 Example: ListDeployments with Pagination

**Current (workload_service.go:280-323):**
```go
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string) ([]DeploymentResponse, error) {
    opts := &metav1.ListOptions{}
    // ...
    deploys, err := client.AppsV1().Deployments(ns).List(ctx, *opts)
    // Returns []DeploymentResponse
}
```

**With Pagination:**
```go
func (s *WorkloadService) ListDeployments(clusterID uint, namespace string, limit int, continueToken, fieldSelector, labelSelector string) (*DeploymentListResponse, error) {
    if limit <= 0 {
        limit = 20
    }
    opts := &metav1.ListOptions{
        Limit: int64(limit),
    }
    if continueToken != "" {
        opts.Continue = continueToken
    }
    if fieldSelector != "" {
        opts.FieldSelector = fieldSelector
    }
    if labelSelector != "" {
        opts.LabelSelector = labelSelector
    }

    ns := namespace
    if ns == "" {
        ns = metav1.NamespaceAll
    }

    deploys, err := client.AppsV1().Deployments(ns).List(ctx, *opts)
    if err != nil {
        return nil, err
    }

    items := make([]DeploymentResponse, 0, len(deploys.Items))
    for _, d := range deploys.Items {
        replicas := int32(0)
        if d.Spec.Replicas != nil {
            replicas = *d.Spec.Replicas
        }
        items = append(items, DeploymentResponse{
            Name:              d.Name,
            Namespace:         d.Namespace,
            Replicas:          replicas,
            AvailableReplicas: d.Status.AvailableReplicas,
            ReadyReplicas:     d.Status.ReadyReplicas,
            Status:            getDeploymentStatus(&d),
            Age:               formatAge(d.CreationTimestamp),
        })
    }

    return &DeploymentListResponse{
        Items:     items,
        Total:     int64(len(items)) + pointer.Int64Value(deploys.ListMeta.RemainingItemCount),
        Continue:  deploys.ListMeta.Continue,
        Remaining: deploys.ListMeta.RemainingItemCount,
    }, nil
}
```

Note: Requires `k8s.io/utils/pointer` for `pointer.Int64Value()` helper.

---

## 2. Frontend Changes

### 2.1 No New Dependencies Required

**Existing dependencies already cover pagination needs:**
- `@tanstack/react-query` v5.x -- handles server-state and caching
- `antd` v5.x -- Table component with built-in pagination
- React state (useState) -- manages pagination UI state

### 2.2 Ant Design Table Pagination Configuration

Ant Design Table's `pagination` prop supports server-side pagination:

```tsx
<Table
  dataSource={data}
  pagination={{
    current: currentPage,
    pageSize: pageSize,
    total: totalCount,
    showSizeChanger: true,
    showQuickJumper: true,
    pageSizeOptions: ['10', '20', '50', '100'],
    onChange: (page, size) => {
      setCurrentPage(page);
      setPageSize(size);
    },
  }}
/>
```

### 2.3 Cursor-Based to Page-Based Adaptation

**Challenge:** K8s cursor pagination doesn't support random access (cannot jump directly to page 5 without iterating through pages 1-4 via continue tokens).

**Recommended Approach: Batch Fetching with Client-Side Pagination Display**

1. Backend uses `limit` parameter (e.g., 100) to fetch batches
2. Frontend accumulates items as user pages forward
3. Ant Design Table handles display pagination of locally cached items

```tsx
interface PaginationState {
  items: DeploymentResponse[];
  continueToken: string | undefined;
  currentPage: number;
  pageSize: number;
  isLoading: boolean;
}

const PAGE_SIZE = 20;
const FETCH_BATCH_SIZE = 100; // Fetch 100 items at a time from K8s API

function DeploymentListPage() {
  const [pagination, setPagination] = useState<PaginationState>({
    items: [],
    continueToken: undefined,
    currentPage: 1,
    pageSize: PAGE_SIZE,
    isLoading: false,
  });

  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const { data, isLoading } = useQuery({
    queryKey: ['deployments', selectedClusterId, selectedNamespace, pagination.continueToken],
    queryFn: () =>
      k8sApi.listDeployments(selectedClusterId!, selectedNamespace, {
        limit: FETCH_BATCH_SIZE,
        continueToken: pagination.continueToken,
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
  });

  // Merge new items when continueToken changes (new fetch triggered)
  useEffect(() => {
    if (data) {
      setPagination(prev => ({
        ...prev,
        items: prev.continueToken
          ? [...prev.items, ...data.items]
          : data.items,
        continueToken: data.continue,
        isLoading: false,
      }));
    }
  }, [data]);

  const handlePageChange = (page: number, pageSize: number) => {
    setPagination(prev => ({ ...prev, currentPage: page, pageSize }));

    // Check if we need to fetch more items for this page
    const neededIndex = page * pageSize;
    if (neededIndex > pagination.items.length && pagination.continueToken) {
      // Need to fetch more - trigger by updating continueToken
      setPagination(prev => ({ ...prev, continueToken: pagination.continueToken, isLoading: true }));
    }
  };

  // Calculate displayed items for current page
  const displayedItems = pagination.items.slice(
    (pagination.currentPage - 1) * pagination.pageSize,
    pagination.currentPage * pagination.pageSize
  );

  return (
    <Table
      columns={columns}
      dataSource={displayedItems}
      rowKey="name"
      loading={isLoading}
      pagination={{
        current: pagination.currentPage,
        pageSize: pagination.pageSize,
        total: pagination.items.length + (pagination.continueToken ? '+' : ''),
        showSizeChanger: true,
        pageSizeOptions: ['10', '20', '50', '100'],
        onChange: handlePageChange,
      }}
    />
  );
}
```

### 2.4 API Client Standardization (frontend/src/api/kubernetes.ts)

Standardize all K8s list APIs to use consistent interface:

```typescript
interface K8sListParams {
  limit?: number;
  continueToken?: string;
  labelSelector?: string;
  fieldSelector?: string;
}

interface K8sListResponse<T> {
  items: T[];
  continue?: string;
  remaining?: number;
  total?: number;
}

// Example: listDeployments
async listDeployments(clusterId: number, namespace: string, params?: K8sListParams): Promise<K8sListResponse<DeploymentResponse>> {
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments`, {
    params: {
      limit: params?.limit ?? 100,
      continueToken: params?.continueToken,
      labelSelector: params?.labelSelector,
    },
  });
  return response.data.data;
}
```

---

## 3. Changes by File

### Backend (Go)

| File | Changes |
|------|---------|
| `services/workload_types.go` | Add `Total`, `Continue`, `Remaining` fields to `DeploymentResponse`, `ServiceResponse`, `ConfigMapResponse`, `SecretResponse` or create new paginated response wrapper types |
| `services/workload_service.go` | Add `limit int` and `continueToken string` params to `ListDeployments`, `ListServices`, `ListConfigMaps`, `ListSecrets`; return paginated response; update `ListPods` return type to include `Total` |
| `controllers/workload_controller.go` | Parse `limit` and `continue` query params; default `limit=20`; pass to service layer |
| `routes/workload_routes.go` | No changes needed (route pattern already flexible) |

### Frontend (React/TypeScript)

| File | Changes |
|------|---------|
| `frontend/src/api/kubernetes.ts` | Standardize list params/response types; add `limit` to all list calls |
| `frontend/src/pages/Kubernetes/PodListPage.tsx` | Replace "Load More" button with Ant Design Table pagination controls |
| `frontend/src/pages/Kubernetes/DeploymentListPage.tsx` | Add pagination: parse `continue` from response, store items, use standard Table pagination |
| `frontend/src/pages/Kubernetes/ServiceListPage.tsx` | Add pagination (same pattern) |
| `frontend/src/pages/Kubernetes/ConfigMapListPage.tsx` | Add pagination (same pattern) |
| `frontend/src/pages/Kubernetes/SecretListPage.tsx` | Add pagination (same pattern) |
| `frontend/src/pages/Kubernetes/HPAListPage.tsx` | Verify/add pagination if HPA uses different service path |

---

## 4. Anti-Patterns to Avoid

| Anti-Pattern | Why Avoid | Correct Approach |
|--------------|-----------|------------------|
| Offset-based pagination for K8s | K8s API server does not support offset parameter | Use limit + continue cursor |
| Fetching all items | Large clusters can have thousands of resources, causing timeouts | Always use limit parameter (default 20) |
| No limit default | K8s API may return very large responses | Default limit should be 20 |
| Ignoring continue token | Causes duplicate data or missing items | Always pass continue token back when provided |
| Separate pagination library | Unnecessary complexity | client-go + manual state management |

---

## 5. Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| No new Go dependencies | HIGH | client-go handles pagination natively |
| Backend pagination pattern | HIGH | Consistent with existing Pod API pattern |
| Ant Design pagination config | HIGH | Standard Table configuration |
| Cursor-to-page adaptation | MEDIUM | Implementation details depend on UX preference |
| HPA pagination | LOW | Need to verify HPAController current state |

---

## 6. Sources

- K8s API Concepts: https://kubernetes.io/docs/reference/using-api/api-concepts/ (cursor pagination via continue token)
- Ant Design Table Pagination: https://ant.design/components/table (pagination prop configuration)
- client-go ListOptions: https://pkg.go.dev/k8s.io/apimachinery/pkg/apis/meta/v1#ListOptions (Limit, Continue fields)
- Existing patterns: `workload_service.go`, `workload_controller.go`, `PodListPage.tsx` (project-specific)
