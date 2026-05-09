# Phase 26 Research: Fault Isolation — Graceful Degradation

**Researched:** 2026-05-09
**Phase:** 26-Fault Isolation
**Domain:** Go/Gin graceful degradation patterns, partial response strategies, concurrent service calls with timeout
**Confidence:** MEDIUM-HIGH

## Summary

Phase 26 implements fault isolation to prevent local errors from cascading and provides graceful degradation when external services timeout. Building on Phase 25's context timeout propagation and error normalization, Phase 26 focuses on **concurrent data fetching with partial results** and **error aggregation** patterns.

**Core challenge:** Endpoints like `/api/v1/k8s/clusters/:cluster_id/overview` make multiple sequential K8s API calls (Nodes, Namespaces, Pods). A timeout on any single call causes the entire endpoint to fail, even though other data may have loaded successfully.

**Solution:** Concurrent goroutine-based fetching with timeout per operation, collecting successful results and aggregating errors for partial response.

**Primary recommendation:** Use `sync.WaitGroup` + channels + `select` with `time.After()` timeout for concurrent external service calls. Return a `PartialResponse` wrapper containing successful data and per-field errors.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Error isolation between APIs | API/Backend | — | Gin handlers run independently; no cross-request contamination |
| Partial response for list APIs | API/Backend | — | Service layer aggregates results from multiple data sources |
| Timeout per external call | API/Backend | — | Context deadline per goroutine, not global request timeout |
| Error aggregation | API/Backend | — | Collect multiple errors, return partial data + metadata |
| Frontend partial data display | Browser/Client | — | UI must handle partial data + warnings |

---

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **Out of Scope:** Circuit Breaker (断路器) — Phase 26 must NOT introduce a full circuit breaker library; timeout + context timeout propagation is sufficient per STATE.md

### Claude's Discretion
- How to structure concurrent fetching (WaitGroup vs errgroup vs channels)
- Partial response format design
- Error aggregation strategy
- Which endpoints need partial response treatment

### Deferred Ideas (OUT OF SCOPE)
- Circuit Breaker library introduction (deferred to v2.0+)
- Sentry/error aggregation service
- Frontend retry mechanisms

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ERR-ISOLATION-02 | 局部错误不扩散 — Single API error (e.g., K8s timeout) should not affect other endpoints in same menu | Gin request isolation is already in place; focus on multi-source endpoints |
| ERR-ISOLATION-04 | 超时降级策略 — External client timeout returns partial data (e.g., list page returns loaded data) + error message, not full page error | Concurrent fetching pattern enables returning successful results while reporting failures |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Go stdlib `sync` | 1.24+ | WaitGroup for concurrent operation tracking | No external dependency, idiomatic Go |
| Go stdlib `channels` | 1.24+ | Result/error collection from goroutines | Built into language, no allocation overhead |
| Go stdlib `time` | 1.24+ | Timeout via `select` + `time.After()` | No external dependency needed |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `golang.org/x/sync/errgroup` | latest | Group concurrent operations with shared context | When all goroutines should cancel on first error (not our case) |
| No circuit breaker library | — | Per Out of Scope | — |

**No new dependencies required** — Phase 26 uses only Go standard library patterns.

---

## Architecture Patterns

### Pattern 1: Concurrent Fetching with WaitGroup + Channels

**What:** Multiple external service calls execute concurrently in goroutines. Each goroutine sends its result (or error) to a channel. Main goroutine collects results with timeout using `select`.

**When to use:** Endpoints that fetch from multiple independent data sources (e.g., cluster overview = nodes + namespaces + pods).

**Example:**
```go
// PartialResponse wraps successful data and errors
type PartialResponse[T any] struct {
    Data  T
    Error *errors.DomainError
}

// GetClusterOverview fetches nodes, namespaces, pods concurrently
func (s *WorkloadService) GetClusterOverview(ctx context.Context, clusterID uint) (*ClusterOverviewResponse, []error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, []error{apperrors.NormalizeK8sError(err, "")}
    }

    // Result channels with buffer size = number of operations
    type result struct {
        nodes    *corev1.NodeList
        ns       *corev1.NamespaceList
        pods     *corev1.PodList
        nodeErr  error
        nsErr    error
        podsErr  error
    }

    results := make(chan result, 1)
    done := make(chan struct{})

    go func() {
        // Fetch all data concurrently
        wg := sync.WaitGroup{}
        wg.Add(3)

        var nodes *corev1.NodeList
        var namespaces *corev1.NamespaceList
        var pods *corev1.PodList
        var nodeErr, nsErr, podsErr error

        // Node fetch
        go func() {
            defer wg.Done()
            nodes, nodeErr = client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
        }()

        // Namespace fetch
        go func() {
            defer wg.Done()
            namespaces, nsErr = client.CoreV1().Namespaces().List(ctx, metav1.ListOptions{})
        }()

        // Pod fetch
        go func() {
            defer wg.Done()
            pods, podsErr = client.CoreV1().Pods("").List(ctx, metav1.ListOptions{})
        }()

        wg.Wait()

        results <- result{nodes, namespaces, pods, nodeErr, nsErr, podsErr}
    }()

    // Wait for results with overall timeout
    select {
    case <-ctx.Done():
        // Request cancelled/timeout — return what we have
        return partialResult, []error{errors.New("ERR_TIMEOUT", "请求超时", errors.LayerService, "")}
    case res := <-results:
        return buildOverviewResponse(res), aggregateErrors(res.nodeErr, res.nsErr, res.podsErr)
    }
}
```

**Anti-pattern to avoid:** Don't use `context.Background()` inside service methods. Use the passed `ctx` which carries the request deadline.

### Pattern 2: Partial Response Wrapper

**What:** A response struct that contains successful data plus metadata about which fields had errors.

**When to use:** Any list endpoint that aggregates multiple data sources.

**Example:**
```go
// PartialListResponse for list endpoints with potential partial failure
type PartialListResponse[T any] struct {
    Items      []T                    `json:"items"`
    Total      int                    `json:"total"`
    Warnings   []PartialError         `json:"warnings,omitempty"`
    Degraded   bool                   `json:"degraded"`
}

type PartialError struct {
    Field   string `json:"field"`
    Code    string `json:"code"`
    Message string `json:"message"`
}

// Example: Frontend can display items while showing warning banner for failed data source
```

### Pattern 3: Timeout Per Operation (Not Global)

**What:** Each external service call has its own timeout context, derived from the parent request context.

**When to use:** Always, when calling external services. Timeout propagation from Phase 25 enables this.

**Example:**
```go
// Derive per-operation timeout from request context
func (s *WorkloadService) ListNodes(ctx context.Context, clusterID uint) ([]NodeResponse, error) {
    // Create a shorter timeout for this specific operation (5 seconds)
    // while the overall request might have 30 second deadline
    ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
    defer cancel()

    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "")
    }

    nodes, err := client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
    if err != nil {
        // context.DeadlineExceeded will be wrapped by normalizer
        return nil, apperrors.NormalizeK8sError(err, "")
    }
    // ...
}
```

**Important:** Don't create unlimited goroutines — limit concurrency with semaphore pattern if many parallel calls needed.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Circuit breaker state tracking | Custom open/half-open/closed state machine | No circuit breaker per Out of Scope | Complexity high, timeout + context deadline sufficient |
| Distributed tracing | Custom trace ID propagation across services | Context timeout per call is local isolation | Not needed at 50-200 user scale |
| Retry with backoff | Custom retry loop with exponential backoff | Let client retry with fresh context | Simplifies service code, client controls retry pace |

**Key insight:** At 50-200 user scale, individual request timeouts + context propagation provide sufficient resilience. Circuit breaker adds complexity without proportional benefit.

---

## Common Pitfalls

### Pitfall 1: Sequential Calls Blocking on Timeout

**What goes wrong:** `GetClusterOverview` calls Nodes API, then Namespaces, then Pods. If Nodes times out after 30s, the entire overview fails even though namespaces and pods could have succeeded.

**Why it happens:** Sequential execution — each call waits for previous to complete.

**How to avoid:** Execute independent calls concurrently in goroutines with per-call timeouts.

**Warning signs:** Endpoint returns 504 after ~30s (timeout duration of first call in sequence).

### Pitfall 2: Goroutine Leak on Request Cancellation

**What goes wrong:** Goroutines spawned for concurrent calls keep running after the HTTP request finishes, wasting resources.

**Why it happens:** No context cancellation check, or not using `defer cancel()` on derived context.

**How to avoid:** Always derive context with cancel function, and check `ctx.Done()` in select statements.

**Warning signs:** Goroutine count grows over time, memory usage increases.

### Pitfall 3: Panic in Goroutine Crashes Server

**What goes wrong:** Unhandled panic inside a goroutine (e.g., nil pointer dereference in K8s client) crashes the entire server.

**Why it happens:** Panic does not propagate across goroutine boundaries — each goroutine needs its own `defer recover()`.

**How to avoid:** Wrap goroutine entry points with panic recovery:
```go
go func() {
    defer func() {
        if r := recover(); r != nil {
            logger.L().Error("goroutine panic", zap.Any("panic", r))
        }
    }()
    // goroutine work
}()
```

### Pitfall 4: Returning Full Error When Partial Data Available

**What goes wrong:** Endpoint fails entirely when one data source fails, even if other data sources returned successfully.

**Why it happens:** Current implementation returns error immediately when any single call fails.

**How to avoid:** Collect all results first, then build response from successful data + warnings for failures.

---

## Code Examples

### Example 1: Concurrent Fetch with Partial result

From `services/workload_service.go` `GetClusterOverview` — current sequential implementation:

```go
// CURRENT (sequential — blocks on first timeout)
func (s *WorkloadService) GetClusterOverview(ctx context.Context, clusterID uint) (*ClusterOverviewResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "")
    }

    // Sequential calls — if any times out, entire overview fails
    nodes, err := client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})  // Call 1
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "list nodes")  // Fails here
    }
    namespaces, err := client.CoreV1().Namespaces().List(ctx, metav1.ListOptions{})  // Never reached
    // ...
}
```

**Target (concurrent — returns what loaded):**
```go
// TARGET (concurrent — returns successful data + warnings)
func (s *WorkloadService) GetClusterOverview(ctx context.Context, clusterID uint) (*ClusterOverviewResponse, []error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, []error{apperrors.NormalizeK8sError(err, "")}
    }

    // Use a struct to collect results
    type fetchResult struct {
        nodes    *corev1.NodeList
        namespaces *corev1.NamespaceList
        pods     *corev1.PodList
        nodeErr  error
        nsErr    error
        podsErr  error
    }

    resultCh := make(chan fetchResult, 1)
    goroutinePanicCh := make(chan any, 1) // for panic recovery

    // Spawn goroutine for concurrent fetch
    go func() {
        defer func() {
            if r := recover(); r != nil {
                goroutinePanicCh <- r
            }
        }()

        wg := sync.WaitGroup{}
        wg.Add(3)

        var nodes *corev1.NodeList
        var namespaces *corev1.NamespaceList
        var pods *corev1.PodList
        var nodeErr, nsErr, podsErr error

        // Each call gets its own 5s timeout context
        go func() {
            defer wg.Done()
            ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
            defer cancel()
            nodes, nodeErr = client.CoreV1().Nodes().List(ctx, metav1.ListOptions{})
        }()

        go func() {
            defer wg.Done()
            ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
            defer cancel()
            namespaces, nsErr = client.CoreV1().Namespaces().List(ctx, metav1.ListOptions{})
        }()

        go func() {
            defer wg.Done()
            ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
            defer cancel()
            pods, podsErr = client.CoreV1().Pods("").List(ctx, metav1.ListOptions{})
        }()

        wg.Wait()
        resultCh <- fetchResult{nodes, namespaces, pods, nodeErr, nsErr, podsErr}
    }()

    // Wait for completion or cancellation
    select {
    case <-ctx.Done():
        return nil, []error{errors.New("ERR_TIMEOUT", "请求超时，请稍后重试", errors.LayerService, "")}
    case panicVal := <-goroutinePanicCh:
        return nil, []error{errors.New("ERR_INTERNAL", "服务器内部错误", errors.LayerService, "")}
    case res := <-resultCh:
        // Build response from successful data
        response := &ClusterOverviewResponse{}
        var errs []error

        if res.nodes != nil && res.nodeErr == nil {
            response.NodeCount = len(res.nodes.Items)
        } else if res.nodeErr != nil {
            errs = append(errs, apperrors.NormalizeK8sError(res.nodeErr, ""))
        }

        // ... similar for namespaces, pods

        return response, errs
    }
}
```

### Example 2: Response Format for Partial Data

```go
// PartialSuccessResponse is returned when some data loaded but not all
type PartialSuccessResponse struct {
    Code      int                    `json:"code"`  // 0 for success (with warnings)
    Message   string                 `json:"message"`
    Data      interface{}            `json:"data"`
    Warnings  []PartialError         `json:"warnings,omitempty"`  // Non-blocking issues
    Degraded  bool                   `json:"degraded"`           // True if partial data
    RequestID string                 `json:"requestId"`
}

type PartialError struct {
    Field   string `json:"field"`   // Which data source failed
    Code    string `json:"code"`    // ERR_K8S_TIMEOUT etc.
    Message string `json:"message"`  // Chinese error message
}

// Usage in controller:
// if len(errs) > 0 && len(data) > 0 {
//     response.PartialSuccess(ctx, data, errs)  // Returns 200 with warnings
// } else if len(errs) > 0 {
//     response.Error(ctx, 504, firstError)  // No data, return error
// } else {
//     response.Success(ctx, data)  // All good
// }
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Sequential calls with global timeout | Concurrent calls with per-call timeout | Phase 26 | Faster response, partial data on failure |
| Return error on first failure | Return partial data + aggregated errors | Phase 26 | Better UX, fault tolerance |
| No panic recovery in goroutines | Panic recovery per goroutine | Phase 26 | Server stability |

**No deprecated patterns** — Phase 26 builds on existing patterns without removing functionality.

---

## Assumptions Log

> List all claims tagged `[ASSUMED]` in this research. The planner and discuss-phase use this section to identify decisions that need user confirmation before execution.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Go 1.24+ `sync.WaitGroup` + channels is the idiomatic pattern for this use case | Architecture Patterns | Other patterns (errgroup, semaphore) could work equally well |
| A2 | Per-call timeout of 5 seconds is appropriate for K8s API calls | Code Examples | Timeout may need tuning based on actual cluster latency |
| A3 | `PartialSuccessResponse` format is acceptable to frontend | Code Examples | Frontend may need different warning display format |
| A4 | Gin middleware already provides request isolation (no cross-request contamination) | Common Pitfalls | Would need additional work if Gin had shared state issues |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

---

## Open Questions

1. **Should concurrent fetching use a semaphore to limit max goroutines?**
   - What we know: `GetClusterOverview` makes 3 calls; manageable without semaphore
   - What's unclear: How many concurrent endpoints will exist; could become an issue with 10+ endpoints
   - Recommendation: Start without semaphore, add if goroutine count becomes problematic

2. **What timeout value per operation?**
   - What we know: Request-level timeout is typically 30s (from Gin or reverse proxy)
   - What's unclear: What's appropriate per-operation timeout (5s, 10s, or derived from request context)?
   - Recommendation: Use 5s for K8s API calls as conservative default

3. **Should degraded responses return HTTP 200 or 206 Partial Content?**
   - What we know: HTTP 200 is used for all success responses
   - What's unclear: Semantically, 200 with `degraded: true` vs 206 with partial data
   - Recommendation: Use 200 with `degraded: true` flag — simpler, consistent with existing pattern

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies identified — Phase 26 uses only Go standard library)

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None — uses existing test infrastructure |
| Quick run command | `go test ./services/... -run TestWorkloadService -v -count=1` |
| Full suite command | `go test ./... -count=1` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ERR-ISOLATION-02 | Single API timeout does not affect other endpoints | Unit | `go test ./services/... -run TestClusterOverview -v` | No — new test |
| ERR-ISOLATION-04 | Timeout returns partial data + error message | Unit | `go test ./services/... -run TestClusterOverviewPartial -v` | No — new test |

### Sampling Rate
- **Per task commit:** Unit tests for modified service methods
- **Per wave merge:** Full suite `go test ./...`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `services/workload_service_test.go` — tests for concurrent `GetClusterOverview` with partial results
- [ ] `pkg/response/partial.go` — new `PartialSuccess` response helper (if needed)
- Framework install: None — using existing Go test infrastructure

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V4 Access Control | No | Not affected by graceful degradation |
| V5 Input Validation | No | Not affected (context deadline handling) |
| V6 Cryptography | No | Not affected |

**Note:** Graceful degradation does not introduce new security concerns. Timeout handling and partial responses are orthogonal to security controls.

---

## Sources

### Primary (HIGH confidence)
- `services/workload_service.go` — Current sequential implementation to be modified
- `pkg/errors/normalizer_external.go` — Existing error normalization for timeout detection
- `pkg/errors/domain_error.go` — DomainError struct for error wrapping
- `pkg/response/response.go` — Response helpers to be extended

### Secondary (MEDIUM confidence)
- Go standard library patterns for concurrent programming (`sync.WaitGroup`, `select`, `time.After`)
- Gin request isolation via goroutine-per-request model

### Tertiary (LOW confidence)
- Timeout duration recommendations (5s) — based on training knowledge, needs validation in production

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — uses only Go stdlib, no new dependencies
- Architecture: MEDIUM-HIGH — patterns well-established, needs implementation validation
- Pitfalls: MEDIUM — goroutine panic recovery and timeout management are known concerns

**Research date:** 2026-05-09
**Valid until:** 2026-06-08 (30 days — stable domain)
