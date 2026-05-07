# Pitfalls Research: SOM-Platform

**Domain:** 公司级运维自动化统一入口平台
**Researched:** 2026-04-21 (general), 2026-04-22 (SSH/script execution), 2026-04-27 (K8s multi-cluster), 2026-04-28 (User Management v1.3), 2026-05-07 (K8s pagination v1.5)
**Confidence:** MEDIUM-HIGH (codebase analysis + K8s API knowledge)

## Critical Pitfalls

### Pitfall 1: 集成层过度工程化
**What:** 初期就试图构建通用集成框架，反而每新增一个集成更难
**Prevention:** 简单优先，每个工具独立对接，第3个以上集成出现重复模式时才抽象
**Phase:** Phase 1 必须明确"简单优先"原则

### Pitfall 2: RBAC 权限模型设计过晚
**What:** 先实现功能再加权限，后期大量改造
**Prevention:** Phase 1 就设计基础RBAC，每个API从第一天就挂鉴权中间件
**Phase:** Phase 1 必须包含基础RBAC

### Pitfall 3: 自动化操作缺乏安全护栏
**What:** "一键触发"没有安全保护，平台变成"一键搞崩生产环境"
**Prevention:** 所有操作必须有确认、审批、审计三重保护
**Phase:** Phase 2 实现自动化触发时必须包含安全机制

### Pitfall 4: 外部服务故障级联
**What:** Jenkins/Prometheus/企微故障拖垮整个平台
**Prevention:** 每个外部调用必须有超时，引入熔断器，前端独立加载
**Phase:** Phase 1 基础架构必须包含超时和降级策略

### Pitfall 5: 实时数据推送的连接风暴
**What:** 50-200用户WebSocket连接数和推送频率导致资源耗尽
**Prevention:** 后端聚合推送，考虑SSE替代，推送频率控制(5-10秒更新)
**Phase:** Phase 2 实现监控看板时必须考虑连接管理

---

## Critical Pitfalls: K8s List Pagination (v1.5)

### Pitfall 48: Offset-Based Pagination on K8s Resources

**What goes wrong:**
Implementing `page` + `pageSize` pagination for K8s resources (like SQL-backed resources), requiring the server to fetch ALL items and slice. For a namespace with 5000 pods, offset pagination would require loading all 5000 items to return page 50.

**Why it happens:**
- Developers familiar with SQL pagination apply the same pattern to K8s
- The existing codebase uses `page` + `pageSize` for Clusters, Users, Hosts, etc.
- K8s API supports `limit` + `continue` cursor pagination which is different

**Consequences:**
- API timeouts on large namespaces
- Memory exhaustion on backend
- User experience is slow or fails entirely

**Prevention:**
- Use K8s-native `limit` + `continue` token pagination
- Never compute offsets: K8s API doesn't support it
- Follow the existing Pod pagination pattern in `services/workload_service.go`

**Code pattern - WRONG:**
```go
// WRONG - offset pagination doesn't work with K8s API
offset := (page - 1) * pageSize
opts := &metav1.ListOptions{
    FieldSelector: fmt.Sprintf("metadata.name!=%s", items[offset:offset+pageSize]),
}
```

**Code pattern - CORRECT:**
```go
// CORRECT - cursor-based pagination
opts := &metav1.ListOptions{
    Limit: int64(limit),
}
if continueToken != "" {
    opts.Continue = continueToken
}
```

**Phase to address:** v1.5 pagination implementation.

---

### Pitfall 49: No Pagination = Memory Issues on Large Namespaces

**What goes wrong:**
Deployments, Services, ConfigMaps, Secrets return ALL items without pagination. A namespace with 200+ resources causes the API response to be huge, causing timeouts and memory issues.

**Why it happens:**
- Pagination was not implemented for these resource types
- Developer assumed namespaces don't have many resources
- Testing only with small namespaces

**Consequences:**
- Backend memory exhaustion on large clusters
- Frontend table renders thousands of rows (UI freeze)
- API timeouts from K8s API server

**Prevention:**
1. Add `limit` parameter to ALL ListXxx methods in WorkloadService
2. Default to reasonable limit (20-50)
3. Return continue token when more items exist

**Current vulnerable endpoints (workload_service.go):**
- `ListDeployments` (line 280) - `metav1.ListOptions{}` with no Limit
- `ListServices` (line 346) - `metav1.ListOptions{}` with no Limit
- `ListConfigMaps` (line 417) - `metav1.ListOptions{}` with no Limit
- `ListSecrets` (line 457) - `metav1.ListOptions{}` with no Limit
- `ListHPAs` in hpa_service.go (line 34) - `metav1.ListOptions{}` with no Limit

**Current backend API signatures (controllers/workload_controller.go):**
- `ListDeployments` (line 137) - No `limit` or `continue` query params parsed
- `ListServices` (line 185) - No `limit` or `continue` query params parsed
- `ListConfigMaps` (line 233) - No `limit` or `continue` query params parsed
- `ListSecrets` (line 255) - No `limit` or `continue` query params parsed

**Phase to address:** v1.5 pagination - these endpoints must be fixed.

---

### Pitfall 50: Inconsistent Pagination State Across Resource Types

**What goes wrong:**
Pods have `limit`/`continue` pagination but other resource types do not. Frontend shows mixed UX — Pods have "Load More" button, others show all items at once.

**Why it happens:**
K8s API supports pagination for ALL resource types via `Limit` and `Continue`, but only Pods were wired up.

**Current state:**

| Resource | Backend Pagination | Frontend Pagination | Pattern |
|----------|-------------------|---------------------|---------|
| Pod | `limit` + `continue` | "Load More" button | Cursor-based |
| Deployment | None | `pagination={false}` | All items |
| Service | None | `pagination={false}` | All items |
| ConfigMap | None | `pagination={false}` | All items |
| Secret | None | `pagination={false}` | All items |
| HPA | None | `pagination={false}` | All items |

**Consequences:**
- Large namespaces return hundreds/thousands of items for non-Pod resources
- Users experience inconsistent behavior across different resource types
- v1.5 milestone "Kubernetes 菜单栏全面分页" is not fulfilled

**Prevention:**
1. Create a **shared pagination helper** in service layer
2. Add `limit` and `continue` query params to ALL list endpoints consistently
3. Return统一的 `PaginatedListResponse` structure for all resources

**Phase to address:** v1.5 - requires consistent backend + frontend changes for all 6 resource types.

---

### Pitfall 51: Continue Token Expiration Causes Silent Failures

**What goes wrong:**
K8s Continue tokens expire after ~5 minutes. If a user loads page 1, waits, then clicks "Next" — they get an `ExpiredToken` error or partial results.

**Why it happens:**
K8s API server marks Continue tokens with `expirationTimestamp`. Expired tokens return error.

**K8s API behavior:**
```json
// First request returns:
{"metadata":{"continue":"eyJ2IjoxLCJkaSI6WyJzeXMiLCI4OTUy...", "remainingItemCount": 1234}}

// After expiration, re-using continue returns:
{"kind":"Status","status":"Failure","message":"ExpiredToken","reason":"ExpiredToken"}
```

**Consequences:**
- User sees error or empty results after waiting
- No graceful degradation
- Data appears to be "lost"

**Prevention:**
```go
// Track token expiration from ListMeta
pods, err := client.CoreV1().Pods(ns).List(ctx, *opts)
if pods.ListMeta.ExpirationTimestamp != nil {
    // Token expires at this time
    // Show warning to user before expiration
}
// Handle ExpiredToken error explicitly
if err != nil && strings.Contains(err.Error(), "ExpiredToken") {
    // Re-fetch from beginning with warning
    return nil, ErrTokenExpired
}
```

**Phase to address:** v1.5 robustness - should be handled in service layer error handling.

---

### Pitfall 52: Missing Total Count Breaks Pagination UX

**What goes wrong:**
K8s API doesn't provide total count. Ant Design Table's pagination needs `total` for "Showing 1-20 of X" display. Without it, users can't gauge dataset size.

**Why it happens:**
K8s list response structure has no `totalCount` field:
```json
{
  "kind": "PodList",
  "items": [...],
  "metadata": {
    "continue": "abc123",
    "remainingItemCount": 500
  }
}
```

**Only `remainingItemCount` is available** — number of items REMAINING after current page.

**Consequences:**
- Table shows "Showing 1-20" with no total
- Users cannot determine if dataset is 30 or 30,000 items
- Jump-to-page functionality is impossible
- "of ?" in pagination UI

**Prevention:**
1. **Accept the limitation** — display "Showing items 1-20" without total
2. **Use remainingItemCount** — on last page: `remaining + currentItems.length` gives estimate
3. **Implement proxy counting** — for small namespaces (<1000 items), make separate count request
4. **Be honest** — show "Unable to determine total count" for large namespaces

**Example response structure:**
```go
type PaginatedK8sResponse struct {
    Items []interface{} `json:"items"`
    Continue string `json:"continue,omitempty"`
    Remaining int64 `json:"remaining,omitempty"`
    // EstimatedTotal is approximate
    EstimatedTotal int64 `json:"estimatedTotal,omitempty"`
}
```

**Phase to address:** v1.5 API design - decide on response structure early.

---

### Pitfall 53: "Load More" Button Pattern Breaks User Expectations

**What goes wrong:**
Current PodListPage uses a "Load More" button instead of proper table pagination. Users expect standard pagination controls (page numbers, total count, jump to page).

**Why it happens:**
K8s Continue token pagination is cursor-based (not offset-based), making standard page number controls impossible to implement directly.

**Current state (PodListPage.tsx):**
```tsx
const [continueToken, setContinueToken] = useState<string | undefined>();
// ...
{data?.continue && (
    <Button onClick={() => setContinueToken(data.continue)}>加载更多</Button>
)}
<Table ... pagination={false} />
```

**Consequences:**
- Users cannot jump to page 10 without clicking 10 times
- No total count displayed
- No "showing X-Y of ?" indicator
- Sort/filter resets on each "Load More"

**Prevention:**
1. **Accept cursor-only pagination** — if true offset pagination is needed, implement proxy layer that accumulates items server-side
2. **OR** use K8s field selectors for server-side filtering instead of frontend filtering
3. Display `RemainingItemCount` to give users sense of "how much more"

**Phase to address:** v1.5 frontend design decision - cursor-only vs offset-based proxy.

---

### Pitfall 54: Mixing Frontend-Only Pagination with K8s Backend Pagination

**What goes wrong:**
If frontend uses Ant Design Table pagination without backend support, it paginates only the cached/displayed slice, not the full dataset.

**Why it happens:**
Ant Design sends `page` + `pageSize` params. If backend returns 20 items and frontend shows page 2, user sees wrong data.

**Wrong pattern:**
```tsx
// WRONG: Frontend paginates but backend has no pagination
<Table
    dataSource={data}  // Only 20 items
    pagination={{ pageSize: 20, total: ??? }}
    onChange={(pagination) => {
        // Backend only knows items 1-20, page 2 is same items
    }}
/>
```

**Consequences:**
- Page 2 shows same items as page 1
- Sort/filter combined with frontend pagination breaks

**Prevention:**
1. **Backend pagination first** — frontend pagination without backend support is broken
2. **Don't use Ant Design Table pagination** if backend doesn't support `limit`/`continue`
3. **OR** implement full dataset caching in frontend (defeats pagination purpose)

**Phase to address:** v1.5 architecture - must resolve backend-first.

---

### Pitfall 55: Continue Token Not Passed Through Correctly

**What goes wrong:**
Frontend displays "Load more" button but clicking it doesn't load the next page because the continue token is not being passed correctly or is being lost in state.

**Why it happens:**
- Query key doesn't include continue token
- State update is async causing race condition
- API client doesn't forward the continue param correctly

**Prevention:**
```tsx
// CORRECT: include continueToken in queryKey
const {
    data,
    isLoading,
} = useQuery({
    queryKey: ['deployments', selectedClusterId, selectedNamespace, continueToken, labelSelector],
    queryFn: () =>
        k8sApi.listDeployments(selectedClusterId!, selectedNamespace, {
            limit: PAGE_SIZE,
            continueToken, // This is critical
            labelSelector: labelSelector || undefined,
        }),
    enabled: !!selectedClusterId,
});
```

**Verification:**
- Click "Load more" button
- Verify network request includes `?continue=<token>`
- Verify returned items are different from previous page

**Phase to address:** v1.5 frontend pagination implementation.

---

### Pitfall 56: Missing Continue Token in API Response

**What goes wrong:**
Backend doesn't return `continue` or `remainingItemCount` in response, so frontend cannot determine if more pages exist.

**Why it happens:**
- Response struct missing these fields
- Service doesn't extract ListMeta.Continue from K8s response
- Fields not exposed in JSON response

**Prevention:**
```go
// Response type MUST include these fields
type DeploymentListResponse struct {
    Items []DeploymentResponse `json:"items"`
    Continue string `json:"continue,omitempty"`
    RemainingItemCount *int64 `json:"remainingItemCount,omitempty"`
}

// Service MUST extract from K8s response
return &DeploymentListResponse{
    Items: items,
    Continue: deploys.ListMeta.Continue,
    RemainingItemCount: deploys.ListMeta.RemainingItemCount,
}, nil
```

**Verification:**
- Call API directly with `?limit=1`
- Response should have `continue` field (non-empty if more items)

**Phase to address:** v1.5 backend pagination implementation.

---

### Pitfall 57: Pagination State Lost on Filter Change

**What goes wrong:**
User applies a label filter while on page 3, but pagination state doesn't reset, causing incorrect results or errors.

**Why it happens:**
- Changing labelSelector doesn't reset continueToken
- TanStack Query caches by queryKey including labelSelector
- Old continue token incompatible with new filter

**Prevention:**
```tsx
// When filter changes, reset pagination
const handleLabelSelectorChange = (newSelector: string) => {
    setLabelSelector(newSelector);
    setContinueToken(undefined); // Reset pagination on filter change
};

// Query key must include all pagination state
queryKey: ['deployments', selectedClusterId, selectedNamespace, continueToken, labelSelector]
```

**Phase to address:** v1.5 frontend filter + pagination interaction.

---

### Pitfall 58: TanStack Query Cache Invalidation with Pagination

**What goes wrong:**
User is on page 3, then creates a new pod. The cache for page 1-3 is stale but invalidation doesn't clear all pages correctly.

**Why it happens:**
With cursor pagination, each page has different query key. Create mutation needs to invalidate all pages.

**Consequences:**
- Page 1 still shows old data after creating new pod
- User confusion about whether creation succeeded
- Cache pollution

**Prevention:**
```tsx
const createPod = useMutation({
    mutationFn: createPod,
    onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['pods'] }); // All pods pages
    }
});

// Use staleTime: 0 for paginated lists
useQuery({
    queryKey: ['pods', clusterId, ns, continueToken],
    queryFn: () => k8sApi.listPods(clusterId, ns, { limit, continueToken }),
    staleTime: 0, // Ensure fresh data
});
```

**Phase to address:** v1.5 cache strategy.

---

### Pitfall 59: Field Selector Combined with Pagination

**What goes wrong:**
User applies a field filter, gets results, then clicks "Next" — but the continue token encodes the original unfiltered list, so page 2 ignores the filter.

**Why it happens:**
Continue token is opaque, encodes the original ListOptions including field selectors. Passing new `fieldSelector` with existing `continue` token causes error or wrong results.

**Prevention:**
1. Each filter change should reset to page 1 and clear continue token
2. Include all params in query key — if filter changes, invalidate all pagination state
3. Warn users — "Filter changes reset pagination"

**Phase to address:** v1.5 frontend filter + pagination.

---

### Pitfall 60: Request Timeout on Large Namespace Pagination

**What goes wrong:**
A namespace with 5000+ resources causes K8s API request to timeout (>30s) or return partial results.

**Why it happens:**
Current timeout in service layer (workload_service.go):
```go
ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
```

For large clusters listing 5000 pods with 500 per page, each request takes ~2-5s. 30s timeout is aggressive on slow clusters.

**Consequences:**
- Partial results returned (first 1000 pods, then timeout)
- Error surfaced to user with no retry
- No graceful degradation

**Prevention:**
1. **Increase timeout** — 60s for first page, 30s for subsequent
2. **Reduce default page size** — smaller pages = faster responses
3. **Implement retry with backoff**
4. **Show loading state** — don't let user think request is complete

**Phase to address:** v1.5 robustness.

---

### Pitfall 61: Hardcoded PAGE_SIZE in Frontend

**What goes wrong:**
Frontend has `const PAGE_SIZE = 20` in PodListPage.tsx. Changing it requires code change.

**Prevention:** Make page size configurable via props/context, or match backend default.

---

### Pitfall 62: Unchecked strconv.Atoi for Pagination Params

**What goes wrong:**
Backend uses `strconv.Atoi(ctx.DefaultQuery("limit", "20"))` without error check:
```go
limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))  // Error ignored!
```

If `limit=abc`, limit becomes 0, then service layer defaults to 20. Silent failure.

**Prevention:**
```go
limit, err := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
if err != nil || limit <= 0 || limit > 500 {
    limit = 20 // Sanitize
}
```

---

### Pitfall 63: NamespaceAll (*) with Pagination Shows Cluster-Wide Results

**What goes wrong:**
Empty namespace defaults to `metav1.NamespaceAll` ("*") for cross-namespace listing. Combined with pagination, this means "page 1 of ALL pods across ALL namespaces" — potentially thousands of items.

**Why it happens:**
```go
ns := namespace
if ns == "" {
    ns = metav1.NamespaceAll
}
```

**Prevention:**
1. **Never default to NamespaceAll** — require explicit namespace selection
2. **Separate endpoints** — `GET /namespaces/{ns}/pods` vs `GET /cluster/pods`
3. **Warn users** — if NamespaceAll is used, clearly indicate "All namespaces" in UI

---

## Critical Pitfalls: User Management & Registration Approval (v1.3)

### Pitfall 23: Pending Users Bypass Authorization Checks

**What goes wrong:**
A user with "pending" or "awaiting_approval" status can still receive a JWT and access protected resources.

**Why it happens:**
- Registration endpoint issues JWT immediately after user creation
- Casbin enforcer only checks role/permission but not user status

**How to avoid:**
- Do NOT issue JWT on registration
- Add `user_status` field to JWT claims, check in auth middleware

**Phase to address:** Phase 1 (Auth Models & Middleware)

---

### Pitfall 24: Casbin Policy Cache Not Invalidated on Role Change

**What goes wrong:**
After an admin changes a user's role, the permission change does not take effect immediately.

**How to avoid:**
- After role change, call `e.LoadPolicy()` or `e.InvalidateCache()`

**Phase to address:** Phase 1 (Auth Models & Middleware)

---

### Pitfall 25: Long-Lived JWT Without Refresh Token Rotation

**What goes wrong:**
With 24-hour JWT sessions, if a token is compromised, attacker has up to 24 hours of access.

**How to avoid:**
- Implement refresh token pattern: short-lived access token + long-lived refresh token

**Phase to address:** Phase 1 (Auth Models & Middleware)

---

### Pitfall 26: IDOR in User Management Endpoints

**What goes wrong:**
Admin can manipulate other users' roles by changing IDs in API requests.

**How to avoid:**
- All user management endpoints require `IsAdmin()` check
- Validate target user ID vs current user

**Phase to address:** Phase 2 (User Management API)

---

### Pitfall 27: Race Condition in Multi-Admin Approval

**What goes wrong:**
Two admins simultaneously approve the same pending user, causing duplicate notifications.

**How to avoid:**
- Use database transaction with `SELECT ... FOR UPDATE`
- Check `status = 'pending'` before approving

**Phase to address:** Phase 2 (User Management API)

---

### Pitfall 28: JWT Claims Not Updated After Role/Status Change

**What goes wrong:**
After admin approves a user, they must log out and back in for changes to take effect.

**How to avoid:**
- Design for eventual consistency
- Or implement token blacklist/checker middleware

**Phase to address:** Phase 1 (Auth Models & Middleware)

---

### Pitfall 29: JWT Stored in localStorage (XSS Risk)

**What goes wrong:**
JWT stored in localStorage can be stolen via XSS attacks.

**How to avoid:**
- Store JWT in httpOnly cookie

**Phase to address:** Phase 1 (Auth Middleware)

---

### Pitfall 30: No Rate Limiting on Registration Endpoint

**What goes wrong:**
Attacker automates fake account registrations.

**How to avoid:**
- Implement rate limiting: 5 registrations per IP per hour

**Phase to address:** Phase 1 (Registration API)

---

### Pitfall 31: Missing Audit Log for User Management Actions

**What goes wrong:**
No record of who changed what for whom and when.

**How to avoid:**
- Every user mutation must be logged

**Phase to address:** Phase 2 (User Management API)

---

### Pitfall 32: Approval Token Predictability or Reuse

**What goes wrong:**
Approval tokens are predictable or can be reused.

**How to avoid:**
- Use cryptographically random tokens (32+ bytes)
- Set 24-48 hour expiration

**Phase to address:** Phase 1 (Registration Flow)

---

## Critical Pitfalls: SSH/Script Execution (v1.1)

### Pitfall 6: Reversible Encryption for SSH Credentials

**What goes wrong:**
SSH credentials stored encrypted but encryption key is static or missing proper key management.

**Prevention:** Use AES-256-GCM, store key in K8s Secret

**Phase to address:** Phase 3 (Backend)

---

### Pitfall 7: SSH Session Goroutine Leak

**What goes wrong:**
Long-running SSH commands cause goroutines to block indefinitely.

**Prevention:** Set `Timeout` on SSH client, use context with deadline

**Phase to address:** Phase 3 (Backend)

---

### Pitfall 8: WebSocket Connection Leak on Disconnect

**What goes wrong:**
When WebSocket connection drops, server-side goroutine is not cleaned up.

**Prevention:** Handle HTTP context cancellation, implement ping/pong heartbeat

**Phase to address:** Phase 3 + 5

---

### Pitfall 9: Shell Injection in Script Execution

**What goes wrong:**
User-controlled script content executed without sanitization.

**Prevention:** Use script interpreters directly, never `bash -c`

**Phase to address:** Phase 3 (Backend)

---

### Pitfall 10: Credential Exposure in Audit Logs

**What goes wrong:**
SSH command output containing sensitive data logged unencrypted.

**Prevention:** Implement output sanitization before logging

**Phase to address:** Phase 5 (Integration)

---

## Critical Pitfalls: K8s Multi-Cluster Management (v1.2)

### Pitfall 11: Kubeconfig Credential Storage Without Proper Encryption

**Prevention:** AES-256-GCM encryption, key from K8s Secret

### Pitfall 12: No Cluster Context Isolation

**Prevention:** Create new client per cluster, no globals

### Pitfall 13: Inadequate Rate Limiting

**Prevention:** Set `client-go` QPS/Burst on REST config

### Pitfall 14: Skipping API Group Version Validation

**Prevention:** Use dynamic client for discovery-first API calls

### Pitfall 15: Watch Connection Leaks from Informers

**Prevention:** Track and close informer stop channels per cluster

### Pitfall 16: YAML Apply Without Validation

**Prevention:** Server-side dry-run before actual apply

---

## Moderate Pitfalls

### Pitfall 17: 资产数据陈旧
### Pitfall 18: 企微审批对接隐含复杂度
### Pitfall 19: 前端状态管理混乱
### Pitfall 20: API响应格式不一致
### Pitfall 21: 没有审计日志
### Pitfall 22: 配置管理与环境差异

---

## Critical Pitfalls: User Management UI Improvements (v1.4)

### Pitfall 36-45 (User Management UI)
See lines above for detailed documentation.

---

## Phase-Specific Warnings

| Phase | Topic | Mitigation |
|-------|-------|------------|
| Phase 1 | 集成框架过度设计 | 简单优先 |
| Phase 1 | RBAC设计过晚 | 每个API挂鉴权 |
| Phase 1 | 没有审计日志 | 中间件自动记录 |
| Phase 2 | WebSocket连接风暴 | SSE+聚合推送 |
| Phase 2 | Jenkins状态同步 | 轮询+Webhook双模式 |
| Phase 2 | 企微审批复杂度 | 预留专门时间 |
| Phase 3 | SSH credential encryption | AES-256-GCM |
| Phase 3 | SSH goroutine leak | Timeout + context |
| Phase 3 | Shell injection | Interpreter allowlist |
| **v1.5** | K8s offset pagination | Use limit+continue, not page+offset |
| **v1.5** | No pagination on large namespaces | Add limit to all ListXxx |
| **v1.5** | Continue token expiration | Handle ExpiredToken error |
| **v1.5** | Missing total count | Use remainingItemCount, accept limitation |
| **v1.5** | Mixed frontend/backend pagination | Backend first, then frontend |
| **v1.5** | Cache invalidation with pagination | Invalidate all pages on mutation |

---

## "Looks Done But Isn't" Checklist

- [ ] **K8s Pagination:** All ListXxx endpoints accept limit/continue parameters
- [ ] **K8s Pagination:** Response includes continue + remainingItemCount for all resource types
- [ ] **K8s Pagination:** Frontend "Load more" actually loads next page
- [ ] **K8s Pagination:** Filter changes reset pagination state
- [ ] **K8s Pagination:** No offset/pageSize used anywhere in K8s API calls
- [ ] **K8s Pagination:** Continue token expiration is handled gracefully
- [ ] **K8s Pagination:** NamespaceAll defaults are explicit, not silent
- [ ] **K8s Pagination:** Timeout values are appropriate for large responses
- [ ] **K8s Pagination:** Cache invalidation clears all pages on create/delete

---

## Sources

**Confidence: MEDIUM-HIGH** — Web search tools returned errors during research. Findings based on:
- Codebase analysis of current implementation (workload_service.go, workload_controller.go, PodListPage.tsx, DeploymentListPage.tsx, kubernetes.ts)
- K8s client-go ListOptions documentation (training data, ~6-18 months stale)
- K8s API official documentation patterns

**Key files analyzed:**
- `services/workload_service.go` - Pod pagination at lines 163-248, other resources lack pagination
- `controllers/workload_controller.go` - Only Pods parse limit/continue params (lines 96-97)
- `frontend/src/pages/Kubernetes/PodListPage.tsx` - "Load More" button pattern
- `frontend/src/pages/Kubernetes/DeploymentListPage.tsx` - No pagination at all
- `frontend/src/api/kubernetes.ts` - Inconsistent API signatures for list methods
- `services/hpa_service.go` - No pagination

---

*Generated: 2026-04-21 (general platform pitfalls)*
*Updated: 2026-04-22 (SSH/script execution pitfalls)*
*Updated: 2026-04-27 (K8s multi-cluster management pitfalls)*
*Updated: 2026-04-28 (User Management v1.3 pitfalls)*
*Updated: 2026-05-07 (K8s pagination v1.5 pitfalls - comprehensive update)*
