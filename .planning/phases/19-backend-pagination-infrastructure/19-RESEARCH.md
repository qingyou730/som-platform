# Phase 19: Backend Pagination Infrastructure - Research

**Researched:** 2026-05-07
**Domain:** Go generics, K8s client-go cursor-based pagination, service layer pagination patterns
**Confidence:** HIGH

## Summary

Phase 19 implements backend pagination infrastructure for K8s workload lists. The core work involves creating a generic `PaginatedResponse[T]` type and updating all WorkloadService and HPAService List methods to support `limit` and `continueToken` parameters, following the cursor-based pagination pattern already established by `ListPods` in Phase 8.

**Primary recommendation:** Use Go generic type `PaginatedResponse[T]` defined in `services/workload_types.go`, following the exact same field structure as existing `PodListResponse`. Update all List methods to accept `(limit int, continueToken string)` parameters and return `*PaginatedResponse[T]`.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Default limit = **20** for all K8s list APIs
- **D-02:** Use `PaginatedResponse[T]` generic type with `Items []T`, `Continue string`, `RemainingItemCount *int64`
- **D-03:** Method signature uses `(limit int, continueToken string)` as parameters
- **D-04:** Invalid/expired continue token returns empty list + `continue = ""`

### Out of Scope (Deferred Ideas)

- Controller layer parameter parsing (Phase 20)
- Frontend pagination controls (Phase 21, 22)
- Continue token expiration handling (v2)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BACK-01 | Create `PaginatedResponse[T]` generic type | Generic type pattern confirmed, same fields as PodListResponse |
| BACK-02 | Type fields: items, continue, remainingItemCount | Exact structure matches PodListResponse (lines 63-68) |
| DEPLOY-01 | ListDeployments limit/continue support | K8s AppsV1().Deployments().List() supports Limit/Continue |
| DEPLOY-02 | DeploymentListResponse with continue + remainingItemCount | Return `*PaginatedResponse[DeploymentResponse]` |
| SVC-01 | ListServices limit/continue support | K8s CoreV1().Services().List() supports Limit/Continue |
| SVC-02 | ServiceListResponse with continue + remainingItemCount | Return `*PaginatedResponse[ServiceResponse]` |
| CM-01 | ListConfigMaps limit/continue support | K8s CoreV1().ConfigMaps().List() supports Limit/Continue |
| CM-02 | ConfigMapListResponse with continue + remainingItemCount | Return `*PaginatedResponse[ConfigMapResponse]` |
| SEC-01 | ListSecrets limit/continue support | K8s CoreV1().Secrets().List() supports Limit/Continue |
| SEC-02 | SecretListResponse with continue + remainingItemCount | Return `*PaginatedResponse[SecretResponse]` |
| HPA-01 | ListHPAs limit/continue support | K8s AutoscalingV2().HorizontalPodAutoscalers().List() supports Limit/Continue |
| HPA-02 | HPAListResponse with continue + remainingItemCount | Return `*PaginatedResponse[HPAResponse]` |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Go Generics | 1.18+ (project uses 1.24+) | Type-safe generic pagination | Reduce code duplication, type-safe |
| client-go | latest | K8s API list pagination | Official K8s SDK, supports Limit/Continue |

### Pattern Reference
| Pattern | Source | Location |
|---------|--------|----------|
| `PodListResponse` | Existing code | `services/workload_types.go:63-68` |
| `ListPods` pagination | Existing code | `services/workload_service.go:162-248` |
| `metav1.ListOptions` | K8s client-go | `k8s.io/apimachinery/pkg/apis/meta/v1` |

## Architecture Patterns

### Recommended Project Structure
```
services/
├── workload_service.go      # List methods updated with pagination
├── workload_types.go       # Add PaginatedResponse[T] generic
├── hpa_service.go           # ListHPAs updated with pagination
├── hpa_types.go            # HPAListResponse updated with pagination
```

### Pattern 1: Generic PaginatedResponse[T]

**What:** Go generic type for all paginated K8s list responses

**When to use:** All K8s resource list operations

**Source:** Pattern follows PodListResponse (`services/workload_types.go:63-68`)

```go
// PaginatedResponse represents paginated list response (BACK-01, BACK-02)
type PaginatedResponse[T any] struct {
    Items      []T     `json:"items"`
    Continue   string  `json:"continue,omitempty"`
    Remaining  *int64  `json:"remainingItemCount,omitempty"`
}
```

### Pattern 2: List Method with Pagination

**What:** Method signature accepting limit and continueToken

**When to use:** All List methods in services

**Source:** ListPods (`services/workload_service.go:163`)

```go
// ListDeployments returns paginated deployments (DEPLOY-01, DEPLOY-02)
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[DeploymentResponse], error) {
    // Validate limit
    if limit <= 0 {
        limit = 20
    }

    // Build ListOptions with pagination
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

    // List with pagination
    deploys, err := client.AppsV1().Deployments(ns).List(ctx, *opts)
    if err != nil {
        return nil, err
    }

    // Transform items...
    items := make([]DeploymentResponse, 0, len(deploys.Items))
    for _, d := range deploys.Items {
        items = append(items, DeploymentResponse{...})
    }

    return &PaginatedResponse[DeploymentResponse]{
        Items:     items,
        Continue:  deploys.ListMeta.Continue,
        Remaining: deploys.ListMeta.RemainingItemCount,
    }, nil
}
```

### Anti-Patterns to Avoid

- **Don't return slice directly:** `[]DeploymentResponse` should be `*PaginatedResponse[DeploymentResponse]` for consistency
- **Don't skip limit validation:** `if limit <= 0 { limit = 20 }` pattern must be applied to all methods
- **Don't ignore continue token:** `if continueToken != ""` check required for subsequent page requests

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Pagination structure | Custom struct per resource | `PaginatedResponse[T]` | K8s all lists share same structure |
| Limit/continue handling | Custom parsing | `metav1.ListOptions{Limit, Continue}` | K8s client-go natively supports |
| Default limit logic | Repeated `if limit <= 0` | Copy from ListPods | Already implemented and tested |

## Common Pitfalls

### Pitfall 1: Missing Limit Validation
**What goes wrong:** Default K8s API behavior returns all items if limit is not set or is <= 0.
**Why it happens:** `metav1.ListOptions{Limit: 0}` is treated as "no limit" by K8s API server.
**How to avoid:** Always apply `if limit <= 0 { limit = 20 }` before building ListOptions.
**Warning signs:** Memory exhaustion with large namespaces, slow API responses.

### Pitfall 2: Forgetting Continue Token in Subsequent Requests
**What goes wrong:** Frontend always requests first page.
**Why it happens:** Frontend doesn't store/forward continue token from response.
**How to avoid:** This is a Phase 21/22 issue, but backend should return `continue = ""` when no more pages.

### Pitfall 3: Not Handling Empty Namespace
**What goes wrong:** `namespace = ""` fails instead of listing all namespaces.
**Why it happens:** K8s API uses `metav1.NamespaceAll` ("*") for cross-namespace queries.
**How to avoid:** Apply `if ns == "" { ns = metav1.NamespaceAll }` pattern (already in ListPods).

### Pitfall 4: Incorrect RemainingItemCount Usage
**What goes wrong:** Returning wrong remaining count to frontend.
**Why it happens:** `ListMeta.RemainingItemCount` is `*int64`, may be nil.
**How to avoid:** Return directly from K8s response - `Remaining: deploys.ListMeta.RemainingItemCount`.

## Code Examples

### Existing Pagination Implementation (ListPods)
```go
// services/workload_service.go:162-248
func (s *WorkloadService) ListPods(clusterID uint, namespace string, limit int, continueToken, fieldSelector, labelSelector string) (*PodListResponse, error) {
    // Validate limit
    if limit <= 0 {
        limit = 20
    }

    opts := &metav1.ListOptions{
        Limit: int64(limit),
    }
    if continueToken != "" {
        opts.Continue = continueToken
    }
    // ...

    pods, err := client.CoreV1().Pods(ns).List(ctx, *opts)
    // ...

    return &PodListResponse{
        Items:     items,
        Continue:  pods.ListMeta.Continue,
        Remaining: pods.ListMeta.RemainingItemCount,
    }, nil
}
```

### HPA Service Current (No Pagination)
```go
// services/hpa_service.go:26-44
func (s *HPAService) ListHPAs(clusterID uint, namespace string) ([]HPAResponse, error) {
    hpas, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).List(ctx, metav1.ListOptions{})
    // Returns []HPAResponse, needs to change to *PaginatedResponse[HPAResponse]
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| No pagination | Cursor-based (limit + continue) | Phase 8 (ListPods) | Pattern established |
| Slice return `[]T` | Pointer to `*PaginatedResponse[T]` | Phase 19 | Unified interface |

**Deprecated/outdated:**
- None for this phase

## Open Questions

1. **Backward compatibility for PodListResponse?**
   - What we know: `PodListResponse` has same fields as `PaginatedResponse[PodResponse]`
   - What's unclear: Whether to keep `PodListResponse` as alias or refactor
   - Recommendation: Keep `PodListResponse` for backward compatibility, new code uses `PaginatedResponse[T]`

2. **HPAListResponse in hpa_types.go?**
   - What we know: `HPAListResponse` currently exists with just `Items []HPAResponse`
   - What's unclear: Whether to update it to `PaginatedResponse[HPAResponse]` or remove
   - Recommendation: Update to use `PaginatedResponse[HPAResponse]`

## Environment Availability

Step 2.6: SKIPPED (no external dependencies - pure Go code changes)

## Validation Architecture

**nyquist_validation: false** — validation architecture section skipped per config.

## Sources

### Primary (HIGH confidence)
- Existing `PodListResponse` structure (`services/workload_types.go:63-68`) — exact pattern to replicate
- Existing `ListPods` implementation (`services/workload_service.go:162-248`) — implementation reference
- K8s client-go `metav1.ListOptions` — official API for Limit/Continue pagination
- Go 1.24+ generic support (project requirement confirms)

### Secondary (MEDIUM confidence)
- Phase 08 context decisions — D-04 pagination strategy, D-05 field/label selectors

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Go generics well-established, K8s client-go pagination is standard
- Architecture: HIGH — Pattern already exists (ListPods), no deviation needed
- Pitfalls: MEDIUM — Known issues documented, mitigation clear

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (30 days - Go generics and K8s client patterns are stable)
