# Project Research Summary

**Project:** SOM-Platform v1.5 - K8s List Pagination
**Domain:** Kubernetes resource list pagination for运维平台
**Researched:** 2026-05-07
**Confidence:** HIGH

## Executive Summary

The v1.5 milestone adds cursor-based pagination to K8s list pages (Deployment, Service, ConfigMap, Secret, HPA). Kubernetes API uses `limit` + `continue` token pagination, fundamentally different from offset-based SQL pagination. Pods already implement this correctly; the other 5 resources return unpaginated arrays causing memory and performance issues on large namespaces. No new dependencies are required -- client-go natively supports cursor pagination via `metav1.ListOptions{Limit, Continue}`.

Key risks: (1) Continue tokens expire ~5 minutes causing silent failures, (2) K8s provides no total count so Ant Design Table pagination UX must be adapted, (3) Mixing frontend-only pagination with unpaginated backend breaks functionality. The recommended approach is cursor-native UI following existing Pod patterns, with a 4-phase build: backend types/services first, then controller/API layer, then frontend hooks, finally page components.

## Key Findings

### Recommended Stack

No new dependencies required. Backend uses existing client-go (`metav1.ListOptions` with `Limit` and `Continue` fields). Frontend uses existing Ant Design Table + TanStack Query. Response types need `Continue` and `RemainingItemCount` fields added.

**Core technologies:**
- **client-go (metav1.ListOptions)** -- K8s API pagination via Limit/Continue -- already in use, native support
- **Ant Design Table** -- pagination prop with `pageSize` and `onChange` -- adapts to cursor via continue token
- **TanStack Query** -- queryKey includes `continueToken` for cache management -- already in use

### Expected Features

**Must have (table stakes):**
- Backend: `limit` and `continue` query parameters on all List endpoints
- Backend: Response includes `continue` token and `remainingItemCount`
- Frontend: Ant Design Table with "Load more" or pagination controls
- Frontend: Continue token passed correctly in API calls

**Should have (competitive):**
- Remaining item count display ("X remaining" indicator)
- Token expiration handling with graceful degradation
- Filter change resets pagination state

**Defer (v2+):**
- Offset-based pagination proxy (server-side item accumulation)
- Infinite scroll with virtual scrolling
- Total count estimation via separate count requests

### Architecture Approach

K8s cursor-based pagination requires sequential iteration via opaque `continue` tokens. Option 1 (Cursor-Native UI) recommended: keep K8s-native pattern, adapt frontend to work with continue tokens. Do NOT implement offset-based pagination for K8s resources -- K8s API server does not support offset parameters. Build order: Backend Types -> Controller/Service Updates -> API Client -> Frontend Hooks -> Page Components.

**Major components:**
1. **Service Layer (workload_service.go)** -- ListXxx methods accept limit, return PaginatedListResponse with continue/remainingItemCount
2. **Controller Layer (workload_controller.go, hpa_controller.go)** -- Parse limit query param, pass to service layer
3. **API Client (kubernetes.ts)** -- TypeScript types for paginated responses, continue token in query params
4. **Page Components** -- Ant Design Table with pagination prop wired to continue token state

### Critical Pitfalls

1. **Offset-based pagination on K8s** -- K8s API does not support offset; using `page`+`pageSize` requires fetching ALL items server-side. Avoid: use limit+continue only.

2. **No pagination on large namespaces** -- Deployments/Services/ConfigMaps/Secrets return all items. A namespace with 500+ resources causes memory exhaustion. Avoid: add limit=20 default to all ListXxx methods.

3. **Continue token expiration (~5 min)** -- K8s tokens expire; user on page 2 after wait gets ExpiredToken error. Avoid: handle error explicitly, re-fetch from start with warning.

4. **Missing total count** -- K8s provides no totalCount, only remainingItemCount on last page. Avoid: show "Showing 1-20" without total, or estimate via remaining + current count.

5. **Frontend pagination without backend support** -- Ant Design sends page+pageSize; if backend returns same 20 items for all pages, page 2 shows identical data. Avoid: backend pagination first, frontend only after.

## Implications for Roadmap

Based on research, suggested phase structure:

### Phase 1: Backend Pagination Infrastructure
**Rationale:** API contract must be defined before frontend integration. Types and service layer changes are foundational.
**Delivers:** PaginatedListResponse types, all ListXxx methods accept limit/continue, return continue token
**Addresses:** Pitfalls 48, 49, 56 (offset pagination, no pagination, missing continue in response)
**Avoids:** Mixing frontend-only pagination with unpaginated backend

### Phase 2: Controller and API Client Updates
**Rationale:** Controllers bridge HTTP params to service layer; API client must standardize request/response types.
**Delivers:** limit query param parsing in all controllers, TypeScript types for paginated responses
**Uses:** client-go ListOptions, PaginatedListResponse types
**Implements:** Controller integration layer

### Phase 3: Frontend Pagination Hooks and PodListPage
**Rationale:** Create reusable pagination state management before updating 5 page components. PodListPage already has partial implementation, upgrade it first.
**Delivers:** useK8sPaginatedList hook, PodListPage with standard Ant Design pagination
**Avoids:** Pitfalls 50, 53, 55 (inconsistent UX, Load More breaks expectations, token not passed through)

### Phase 4: Remaining Page Components
**Rationale:** Deployment, Service, ConfigMap, Secret, HPAListPage follow same pattern once hooks exist.
**Delivers:** All 5 pages with proper pagination
**Avoids:** Pitfalls 57, 58, 59 (pagination state lost on filter, cache invalidation, field selector combined with pagination)

### Phase Ordering Rationale

- **Backend first**: Pagination must work at API level before UI can display it correctly
- **Types define contract**: PaginatedListResponse structure should be consistent across all resources
- **Hooks before pages**: Reusable pagination state management reduces duplication and bugs
- **PodListPage first**: Already has cursor pagination, just needs UI upgrade from "Load More" to Table pagination
- **HPA last**: HPAController may use different service path, verify after other resources are working

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1:** HPAController verification -- HPA may use different service path than WorkloadService, needs code inspection before estimating effort

Phases with standard patterns (skip research-phase):
- **Phase 1:** ListXxx methods with limit/continue -- well-documented K8s API pattern, existing Pod implementation to copy
- **Phase 2:** Controller param parsing -- existing pattern in ListPods handler (lines 96-97 of workload_controller.go)
- **Phase 3:** Ant Design Table pagination -- standard component configuration, well documented

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | No new dependencies, client-go + antd + tanstack query all in use |
| Features | HIGH | Table stakes clear, MVP scope well-defined |
| Architecture | HIGH | Cursor-native approach is K8s-recommended pattern, existing Pod implementation validates approach |
| Pitfalls | HIGH | 10+ pitfalls documented with code patterns, Prevention strategies clear |

**Overall confidence:** HIGH

### Gaps to Address

- **HPA service path**: HPAController may use HPAService instead of WorkloadService, need to verify during Phase 1 before estimating
- **Frontend cursor-to-page adaptation**: Batch fetching with client-side pagination display is recommended approach but implementation details depend on UX review
- **Continue token expiration UI**: How to handle gracefully -- show warning before expiration? Auto-refresh? Needs UX decision

## Sources

### Primary (HIGH confidence)
- `services/workload_service.go` (lines 163-248) -- Existing Pod pagination implementation
- `services/workload_types.go` -- PodListResponse type structure
- `controllers/workload_controller.go` (lines 96-97) -- ListPods limit/continue param parsing
- `frontend/src/pages/Kubernetes/PodListPage.tsx` -- Existing "Load More" button pattern
- Kubernetes API Concepts: https://kubernetes.io/docs/reference/using-api/api-concepts/#retrieving-large-results-sets

### Secondary (MEDIUM confidence)
- client-go ListOptions documentation -- K8s API patterns via training data
- Ant Design Table pagination -- https://ant.design/components/table

### Tertiary (LOW confidence)
- Continue token expiration timing -- K8s documentation specifies ~5 minutes but exact behavior may vary by server configuration

---

*Research completed: 2026-05-07*
*Ready for roadmap: yes*
