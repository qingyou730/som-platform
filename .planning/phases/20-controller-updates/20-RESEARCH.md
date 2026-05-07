# Phase 20: Controller Updates - Research

**Researched:** 2026-05-07
**Domain:** Go Gin Controller Layer / K8s List API Parameter Parsing
**Confidence:** HIGH

## Summary

Phase 20 requires updating 5 controller handlers to parse `limit` and `continue` query parameters and pass them to the already-updated Service layer (completed in Phase 19). The reference implementation is `ListPods` in `workload_controller.go:86-108` which already has correct limit/continue parsing. The 4 other WorkloadController handlers and the HPAController's `ListHPAs` handler are missing this parsing.

**Primary recommendation:** Copy the limit/continue parsing pattern from `ListPods` to the other 4 handlers in `workload_controller.go` and update `ListHPAs` in `hpa_controller.go`. Service layer already validates and handles these parameters correctly.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Default limit = 20 (Phase 19 D-01)
- **D-02:** Parse pattern: `strconv.Atoi(ctx.DefaultQuery("limit", "20"))` + `ctx.Query("continue")`
- **D-03:** Continue token invalid: Service layer returns empty list + continue = "" (no Controller handling needed)

### Claude's Discretion
- Implementation approach: follow `ListPods` reference exactly

### Deferred Ideas (OUT OF SCOPE)
- Continue token expiration handling (defer to v2)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DEPLOY-03 | ListDeployments Controller limit/continue parsing | Handler needs update - see current state below |
| SVC-03 | ListServices Controller limit/continue parsing | Handler needs update - see current state below |
| CM-03 | ListConfigMaps Controller limit/continue parsing | Handler needs update - see current state below |
| SEC-03 | ListSecrets Controller limit/continue parsing | Handler needs update - see current state below |
| HPA-03 | ListHPAs Controller limit/continue parsing | Handler needs update - see current state below |

## Current Handler State

### Reference Implementation: ListPods (ALREADY DONE)
**Location:** `controllers/workload_controller.go:86-108`

```go
func (c *WorkloadController) ListPods(ctx *gin.Context) {
    // ... clusterID and namespace parsing ...

    // Parse query parameters - THIS IS THE PATTERN
    limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
    continueToken := ctx.Query("continue")
    fieldSelector := ctx.Query("fieldSelector")
    labelSelector := ctx.Query("labelSelector")

    pods, err := c.svc.ListPods(clusterID, namespace, limit, continueToken, fieldSelector, labelSelector)
    // ... error handling and response ...
}
```

### ListDeployments (NEEDS UPDATE)
**Location:** `controllers/workload_controller.go:137-156`

| Item | Current | Required |
|------|---------|----------|
| limit param | MISSING | Add: `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))` |
| continue param | MISSING | Add: `continueToken := ctx.Query("continue")` |
| Service call | `ListDeployments(clusterID, namespace, fieldSelector, labelSelector)` | `ListDeployments(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)` |

### ListServices (NEEDS UPDATE)
**Location:** `controllers/workload_controller.go:185-204`

| Item | Current | Required |
|------|---------|----------|
| limit param | MISSING | Add: `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))` |
| continue param | MISSING | Add: `continueToken := ctx.Query("continue")` |
| Service call | `ListServices(clusterID, namespace, fieldSelector, labelSelector)` | `ListServices(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)` |

### ListConfigMaps (NEEDS UPDATE)
**Location:** `controllers/workload_controller.go:233-252`

| Item | Current | Required |
|------|---------|----------|
| limit param | MISSING | Add: `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))` |
| continue param | MISSING | Add: `continueToken := ctx.Query("continue")` |
| Service call | `ListConfigMaps(clusterID, namespace, fieldSelector, labelSelector)` | `ListConfigMaps(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)` |

### ListSecrets (NEEDS UPDATE)
**Location:** `controllers/workload_controller.go:255-274`

| Item | Current | Required |
|------|---------|----------|
| limit param | MISSING | Add: `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))` |
| continue param | MISSING | Add: `continueToken := ctx.Query("continue")` |
| Service call | `ListSecrets(clusterID, namespace, fieldSelector, labelSelector)` | `ListSecrets(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)` |

### ListHPAs (NEEDS UPDATE)
**Location:** `controllers/hpa_controller.go:25-44`

| Item | Current | Required |
|------|---------|----------|
| limit param | MISSING | Add: `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))` |
| continue param | MISSING | Add: `continueToken := ctx.Query("continue")` |
| Service call | `ListHPAs(clusterID, namespace)` | `ListHPAs(clusterID, namespace, limit, continueToken)` |

## Service Layer Signatures (Phase 19 Complete)

These signatures already accept limit/continue - no changes needed:

```go
// services/workload_service.go
func (s *WorkloadService) ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[DeploymentResponse], error)
func (s *WorkloadService) ListServices(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[ServiceResponse], error)
func (s *WorkloadService) ListConfigMaps(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[ConfigMapResponse], error)
func (s *WorkloadService) ListSecrets(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[SecretResponse], error)

// services/hpa_service.go
func (s *HPAService) ListHPAs(clusterID uint, namespace string, limit int, continueToken string) (*PaginatedResponse[HPAResponse], error)
```

## Standard Stack

| Component | Library/Pattern | Purpose |
|-----------|-----------------|---------|
| Parameter parsing | `strconv.Atoi(ctx.DefaultQuery("limit", "20"))` | Convert string query param to int |
| Query access | `ctx.Query("continue")` | Get continue token from request |
| Response type | `*PaginatedResponse[T]` | Phase 19 unified paginated response |
| Error handling | Service validates limit <= 0, sets default 20 | Controller ignores strconv.Atoi error |

## Architecture Patterns

### Pattern: Query Parameter Parsing (Reference: ListPods)
```go
// Parse query parameters
limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
continueToken := ctx.Query("continue")
fieldSelector := ctx.Query("fieldSelector")
labelSelector := ctx.Query("labelSelector")

// Pass to service
result, err := c.svc.ListResources(clusterID, namespace, fieldSelector, labelSelector, limit, continueToken)
```

**Key insight:** `strconv.Atoi` error is ignored because `DefaultQuery("limit", "20")` guarantees a valid string. If parsing fails, Go's Atoi returns 0, but Service layer handles `limit <= 0` by setting default 20.

### Anti-Patterns to Avoid
- **Manually validating limit:** Service layer already handles `limit <= 0` by defaulting to 20
- **Checking continue token format:** Service layer handles invalid tokens by returning empty list + continue = ""
- **Returning error for missing continue:** Empty continue is valid (first page request)

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Limit validation | Custom validation logic | Service layer handles | Already implemented in Phase 19 |
| Continue token parsing | Custom base64/format validation | Service layer handles | K8s API handles internally |
| Response wrapping | Custom response builders | `response.Success(ctx, paginatedResult)` | Already follows unified format |

## Common Pitfalls

### Pitfall 1: Parameter Order Mismatch
**What goes wrong:** Service call fails with "too many arguments" or wrong data.
**Why it happens:** Service signatures have `limit, continueToken` as last two params.
**How to avoid:** Match the exact signature order from Service layer.
**Warning signs:** Compiler error "not enough arguments" or runtime data appearing in wrong fields.

### Pitfall 2: Forgetting strconv Import
**What goes wrong:** Code fails to compile.
**Why it happens:** `strconv.Atoi` requires `import "strconv"`.
**How to avoid:** Verify `strconv` is imported (hpa_controller.go currently lacks it).
**Warning signs:** `undefined: strconv` in build output.

### Pitfall 3: Applying Pattern to Wrong Handler
**What goes wrong:** Wrong handler gets updated.
**Why it happens:** Multiple similar handler methods.
**How to avoid:** Update only: ListDeployments, ListServices, ListConfigMaps, ListSecrets, ListHPAs.
**Warning signs:** Accidentally modifying ListPods (already done) or Get* handlers.

## Verification Approach

### Compile Verification
```bash
go build ./controllers/...
```
Should succeed with no errors.

### Runtime Verification (Manual API Testing)
```bash
# Test limit parameter
curl "http://localhost:8080/api/v1/k8s/clusters/1/namespaces/default/deployments?limit=5"

# Test continue token (second page)
curl "http://localhost:8080/api/v1/k8s/clusters/1/namespaces/default/deployments?limit=5&continue=<token_from_previous_response>"
```

### Response Structure Verification
Successful response should match:
```json
{
  "items": [...],
  "continue": "token_for_next_page_or_empty",
  "remainingItemCount": number_or_null
}
```

### Edge Cases to Test
1. `limit=0` or missing limit -> defaults to 20
2. Invalid `continue` token -> returns empty items with continue=""
3. `limit=100` -> returns up to 100 items
4. Empty namespace -> lists across all namespaces

## State of the Art

No changes - Phase 20 is purely controller-layer parameter passing to existing service layer.

## Open Questions

None - Phase 19 fully specified the service interfaces and Phase 20 scope is clearly defined.

## Environment Availability

Step 2.6: SKIPPED (no external dependencies - purely code edits to existing Go files)

## Sources

### Primary (HIGH confidence)
- `controllers/workload_controller.go` - ListPods reference implementation
- `controllers/hpa_controller.go` - ListHPAs current state (needs update)
- `services/workload_service.go` - Service signatures (Phase 19 complete)
- `services/hpa_service.go` - Service signatures (Phase 19 complete)
- `.planning/phases/20-controller-updates/20-CONTEXT.md` - Phase decisions

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Pattern is established by Phase 08/19
- Architecture: HIGH - Follows existing ListPods reference
- Pitfalls: HIGH - Known issues documented with clear prevention

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (phase scope is narrow, no external factors)
