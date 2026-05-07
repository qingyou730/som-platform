# Research: K8s List Pagination Architecture

**Domain:** Kubernetes resource list pagination integration
**Project:** SOM-Platform
**Milestone:** v1.5 Kubernetes 菜单栏全面分页
**Researched:** 2026-05-07
**Confidence:** HIGH

---

## Executive Summary

The v1.5 milestone adds pagination to K8s list pages (Deployment, Service, ConfigMap, Secret, HPA, Pod). Current state shows mixed patterns: Pods already use cursor-based pagination with "Load More", while other resources return unpaginated arrays. The key architectural challenge is that Kubernetes API uses cursor-based pagination (via `continue` token), NOT offset-based pagination. This requires either adapting the UI to cursor patterns or implementing server-side accumulation for offset-style controls.

**Key Findings:**
1. Pods already support cursor-based pagination via `limit` + `continueToken`
2. Deployments, Services, ConfigMaps, Secrets, HPA return plain arrays (no pagination)
3. K8s API does NOT support offset-based pagination natively
4. Frontend all uses `pagination={false}` except Pods which has "Load More" button
5. Recommended approach: Extend cursor-based pagination to all resources with Ant Design Table pagination controls

---

## Current Architecture Analysis

### Backend (Gin + client-go)

| Resource | Current List Method | Pagination | Response Type |
|----------|---------------------|------------|---------------|
| Pod | `ListPods()` | `limit` + `continueToken` | `PodListResponse{items, continue, remaining}` |
| Deployment | `ListDeployments()` | None | `[]DeploymentResponse` |
| Service | `ListServices()` | None | `[]ServiceResponse` |
| ConfigMap | `ListConfigMaps()` | None | `[]ConfigMapResponse` |
| Secret | `ListSecrets()` | None | `[]SecretResponse` |
| HPA | `ListHPAs()` | None | `[]HPAResponse` |

### Frontend (React + Ant Design Table)

| Page | Current Pattern | Pagination Control |
|------|-----------------|-------------------|
| PodListPage | "Load More" button with `continueToken` | None (cursor-based) |
| DeploymentListPage | Full fetch, no pagination | `pagination={false}` |
| ServiceListPage | Full fetch, no pagination | `pagination={false}` |
| ConfigMapListPage | Full fetch, no pagination | `pagination={false}` |
| SecretListPage | Full fetch, no pagination | `pagination={false}` |
| HPAListPage | Full fetch, no pagination | `pagination={false}` |

---

## Kubernetes API Pagination Constraints

### Cursor-Based Pagination (Native K8s)

Kubernetes API uses cursor-based pagination via `Continue` token:

```
GET /api/v1/namespaces/{ns}/pods?limit=20
Response: {
  items: [...],
  continue: "encoded_cursor_token",
  remainingItemCount: 150  // optional, indicates more exist
}
GET /api/v1/namespaces/{ns}/pods?limit=20&continue=encoded_cursor_token
```

**Response Structure (from client-go):**
```go
// metav1.ListMeta contains:
type ListMeta struct {
    Continue      string `json:"continue,omitempty"`
    ResourceVersion string `json:"resourceVersion"`
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}
```

### Why Offset Pagination Fails Natively

K8s API does NOT support `?offset=40&limit=20`. The API design assumes:
1. Clients iterate sequentially through large result sets
2. State is maintained server-side via continue tokens
3. No concept of "total results" or "page X of Y"

### API Limitations Summary

| Feature | Supported | Notes |
|---------|-----------|-------|
| `limit` parameter | Yes | Controls page size |
| `continue` token | Yes | Opaque cursor for next page |
| `remainingItemCount` | Yes | Only on last page (when continue is empty) |
| Offset-based pagination | No | Must simulate client-side |
| Total count | No | Only estimated via remainingItemCount |
| Jump to page N | No | Must iterate through all previous pages |

---

## Integration Strategy

### Option 1: Cursor-Native UI (Recommended)

Keep existing "Load More" pattern but enhance with pagination metadata and Ant Design Table integration.

**Backend Changes:**
- Add `limit` parameter to all List methods (not just Pods)
- Return `continue` and `remainingItemCount` for all resources

**Frontend Changes:**
- Replace "Load More" button with Ant Design `Table` pagination component
- Use `pagination={{ pageSize, onChange }}` with `total` derived from `remainingItemCount`

**Pros:** K8s-native, memory-efficient, works with large clusters
**Cons:** Cannot jump to arbitrary page, no "Page 3 of 15" display

### Option 2: Client-Side Pagination with Prefetch

Fetch N pages upfront (e.g., 100 items = 5 pages), paginate client-side.

**Pros:** Standard UX with full pagination controls
**Cons:** Memory issues with 1000+ items, latency for large namespaces

### Option 3: Server-Side Accumulation (Full Offset Support)

Proxy accumulates items until offset is reached, then returns slice.

**Pros:** True offset pagination UX
**Cons:** Timeout risk for deep offsets, inefficient, complex

---

## Recommended Approach for v1.5

**Use Option 1 (Cursor-Native) with Enhanced UI** because:
1. K8s-native, no memory/timeout issues
2. Works correctly for clusters with 1000+ resources
3. Ant Design Table supports this pattern via `pagination.onChange`

### Implementation Pattern

**Backend Response Envelope:**
```go
// Generic paginated list response
type PaginatedListResponse[T any] struct {
    Items    []T    `json:"items"`
    Continue string `json:"continue,omitempty"`
    Limit    int    `json:"limit"`
    // RemainingItemCount is only meaningful when Continue is empty (last page)
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}
```

**Frontend Integration:**
```tsx
<Table
  dataSource={items}
  pagination={{
    pageSize: limit,
    showSizeChanger: true,
    onChange: (page, newLimit) => {
      // If going forward: use continue token
      // If going backward: refetch from start (K8s limitation)
    },
    // Cannot show "Page X of Y" - K8s doesn't support this
    // Show instead: "Showing {start}-{end} of ~{estimatedTotal}"
  }}
/>
```

---

## Component Changes

### Backend: Service Layer Changes

| File | New/Modified | Changes |
|------|--------------|---------|
| `services/workload_types.go` | Modify | Add `PaginatedListResponse[T]` generic type for non-pod resources |
| `services/workload_service.go` | Modify | `ListDeployments`, `ListServices`, `ListConfigMaps`, `ListSecrets` add `limit int` param, return paginated response with continue token |
| `controllers/workload_controller.go` | Modify | Parse `limit` query param, pass to service |
| `controllers/hpa_controller.go` | Modify | Parse `limit` query param |

### Backend: New Response Types

```go
// Generic paginated list response
type PaginatedListResponse[T any] struct {
    Items    []T    `json:"items"`
    Continue string `json:"continue,omitempty"`
    Limit    int    `json:"limit"`
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}

// For non-pod resources, wrap in paginated envelope
type DeploymentListResponse struct {
    Items    []DeploymentResponse `json:"items"`
    Continue string `json:"continue,omitempty"`
    Limit    int    `json:"limit"`
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}
```

### Frontend: API Layer Changes

| File | New/Modified | Changes |
|------|--------------|---------|
| `frontend/src/api/kubernetes.ts` | Modify | Update list API functions to accept `limit` param, update response types |

### Frontend: Page Component Changes

| File | New/Modified | Changes |
|------|--------------|---------|
| `PodListPage.tsx` | Modify | Replace "Load More" with standard pagination controls |
| `DeploymentListPage.tsx` | Modify | Add pagination prop to Table |
| `ServiceListPage.tsx` | Modify | Add pagination prop to Table |
| `ConfigMapListPage.tsx` | Modify | Add pagination prop to Table |
| `SecretListPage.tsx` | Modify | Add pagination prop to Table |
| `HPAListPage.tsx` | Modify | Add pagination prop to Table |

---

## Data Flow Changes

### Current Flow (Example: DeploymentListPage)

```
useQuery → k8sApi.listDeployments() → GET /deployments → []
→ Table dataSource={deployments}
```

### New Flow

```
useQuery → k8sApi.listDeployments(limit=20) → GET /deployments?limit=20
→ { items: [], continue: "token", limit: 20 }
→ Table pagination={{ pageSize: 20 }}
→ onChange(page) → fetch next page with continue token
```

### PodListPage Flow Change

**Before:**
```
useQuery → k8sApi.listPods(limit=20, continueToken) → { items, continue }
→ Table pagination={false}
→ "Load More" button sets continueToken state
```

**After:**
```
useQuery → k8sApi.listPods(limit=20, continueToken) → { items, continue }
→ Table pagination={{
    pageSize: 20,
    onChange: (page, limit) => setContinueToken(continue),
    showTotal: (total, range) => `Showing ${range[0]}-${range[1]} of ~${total + range[0]}`
  }}
```

---

## Build Order

### Phase 1: Backend Types First
1. Add `PaginatedListResponse[T]` to `workload_types.go`
2. Modify all `List*` methods in `workload_service.go` to accept `limit` and return paginated response
3. Add `ListOptions{Limit}` to all K8s API calls

**Reasoning:** Backend types and API contracts should be defined before frontend integration.

### Phase 2: Controller Updates
1. Add `limit` query param parsing in `workload_controller.go`
2. Update all list handlers to pass limit to service
3. Update `hpa_controller.go` similarly

### Phase 3: API Client Update
1. Update TypeScript types in `kubernetes.ts`
2. Add `limit` parameter to all list API calls
3. Update response types to include `continue` token

### Phase 4: Frontend Pagination Hooks
1. Create pagination state management (continue token storage)
2. Extend existing TanStack Query patterns with `continue` token handling
3. Or create `useK8sPaginatedList` custom hook for cursor-based pagination

### Phase 5: Page Component Updates (in order)
1. `PodListPage.tsx` - Replace "Load More" with standard pagination
2. `DeploymentListPage.tsx` - Add pagination
3. `ServiceListPage.tsx` - Add pagination
4. `ConfigMapListPage.tsx` - Add pagination
5. `SecretListPage.tsx` - Add pagination
6. `HPAListPage.tsx` - Add pagination

---

## Cursor vs Offset UX Tradeoff

| UX Feature | Cursor Pagination | Offset Pagination |
|------------|-------------------|-------------------|
| Jump to page 5 | Not possible | Supported |
| "Page 3 of 15" display | Not possible | Supported |
| Total count | Only after last page | Immediate |
| Memory efficiency | High | Low |
| Works with 100k items | Yes | No |
| K8s-native | Yes | No |

**Recommendation:** Accept cursor-based limitations. For v1.5, implement pagination controls that show "Showing 1-20" based on remainingItemCount. Do not attempt offset emulation server-side.

---

## Files to Modify

### Backend (Go)
- `services/workload_types.go` - Add PaginatedListResponse type
- `services/workload_service.go` - Update all List* methods to support limit and return continue token
- `controllers/workload_controller.go` - Add limit param parsing for all list endpoints
- `controllers/hpa_controller.go` - Add limit param parsing

### Frontend (TypeScript/React)
- `frontend/src/api/kubernetes.ts` - Update types and API functions
- `frontend/src/pages/Kubernetes/PodListPage.tsx` - Replace Load More
- `frontend/src/pages/Kubernetes/DeploymentListPage.tsx` - Add pagination
- `frontend/src/pages/Kubernetes/ServiceListPage.tsx` - Add pagination
- `frontend/src/pages/Kubernetes/ConfigMapListPage.tsx` - Add pagination
- `frontend/src/pages/Kubernetes/SecretListPage.tsx` - Add pagination
- `frontend/src/pages/Kubernetes/HPAListPage.tsx` - Add pagination

---

## Integration Points Summary

### Service Layer Integration
- `ListDeployments(clusterID, namespace, limit, fieldSelector, labelSelector) *PaginatedListResponse`
- `ListServices(clusterID, namespace, limit, fieldSelector, labelSelector) *PaginatedListResponse`
- `ListConfigMaps(clusterID, namespace, limit, fieldSelector, labelSelector) *PaginatedListResponse`
- `ListSecrets(clusterID, namespace, limit, fieldSelector, labelSelector) *PaginatedListResponse`
- `ListHPAs(clusterID, namespace, limit) *PaginatedListResponse`

### Controller Integration
- Parse `limit` query param (default 20)
- Pass limit to service layer
- Return `PaginatedListResponse` as JSON

### Frontend Integration
- TanStack Query `queryKey` includes `continueToken`
- Ant Design Table `pagination.onChange` handles page transitions
- "Load More" replaced with standard pagination UI

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Using existing client-go TypedClient pattern |
| Architecture | HIGH | Cursor-based pagination is K8s-native approach |
| Integration | HIGH | All components identified, changes are additive |
| Build Order | MEDIUM | Dependencies clear, actual order may vary |

---

## Sources

**Confidence Level:** HIGH (verified against existing codebase and Kubernetes API documentation)

- `services/workload_service.go` — Existing ListPods implementation with continue token
- `services/workload_types.go` — PodListResponse type structure
- `controllers/workload_controller.go` — ListPods handler with limit/continue parsing
- `frontend/src/api/kubernetes.ts` — k8sApi.listPods with limit/continueToken
- `frontend/src/pages/Kubernetes/PodListPage.tsx` — Existing "Load More" pattern
- Kubernetes API Pagination: https://kubernetes.io/docs/reference/using-api/api-concepts/#retrieving-large-results-sets

---

*Architecture research for: v1.5 Kubernetes 菜单栏全面分页*
*Researched: 2026-05-07*
