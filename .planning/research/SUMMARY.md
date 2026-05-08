# Project Research Summary

**Project:** SOM-Platform v2.0 — Full-Chain Error Tracking & Structured Logging
**Domain:** Go/Gin REST API — error handling and structured logging enhancements
**Researched:** 2026-05-08
**Confidence:** HIGH

## Executive Summary

SOM-Platform v2.0 addresses the critical gap in error handling and observability. The current codebase has 220+ `if err != nil` patterns but only 4 `fmt.Errorf %w` calls and 4 `errors.Is/As/Unwrap` calls, resulting in errors that lose context, leak internal details to clients, and cannot be correlated across layers. Research confirms this is a well-understood domain with standard Go 1.20+ patterns requiring no new dependencies.

The recommended approach is phased: (1) add request ID propagation and structured error types as pure additive changes with no breaking APIs, (2) update response format to include request ID (breaking but localized), (3) migrate service layer to use error wrappers for external clients, (4) finalize repository layer and circuit breaker integration. This order respects dependencies while delivering observability early.

Key risks are error message leaking (30+ controller locations use `err.Error()` in responses), context.Background() usage in request paths (causing timeout propagation failures), and breaking API compatibility when adding requestId to responses. Mitigation strategies are well-documented in research.

## Key Findings

### Recommended Stack

**No new dependencies required.** Go 1.20+ standard library `errors` package (`errors.Is`, `errors.As`, `fmt.Errorf %w`) is sufficient for full-chain error handling. The existing Zap logger needs configuration enhancement (caller skip, function key) but no version change.

**Core technologies:**
- **Go standard `errors`**: Error wrapping with `%w`, `errors.Is/As` — already sufficient, no cockroachdb/errors needed
- **Zap v1.35.x**: Already in use; enhance with `AddCallerSkip(1)` and `EncoderConfig.FunctionKey`
- **`github.com/google/uuid`**: Request ID generation (pure Go, no dependencies)
- **`gin-contrib/requestid`** (optional): Or write custom 10-line middleware

### Expected Features

**Must have (table stakes) — v2.0 MVP:**
- Request ID middleware — generates UUID per request, stores in context, returns in `X-Request-ID` header
- `DomainError` type with codes — custom error type with `Code`, `Message`, `Cause`, `Layer` fields and `Unwrap()`
- Error helpers per domain — `NewK8sError()`, `NewDBError()`, `NewAuthError()` constructors
- Unified error response — `Response` struct with `{code, message, data, requestId}`
- Structured logger with request ID — contextual logger attaching request ID to all log entries
- K8s error normalization — map client-go errors to DomainError with meaningful codes
- Panic recovery middleware — `gin.Recovery()` with structured logging

**Should have (competitive) — v2.x:**
- Prometheus error normalization — map query API errors
- SSH executor error normalization — map connection and auth errors
- Duration tracking in service layer — `time.Since()` logged on all operations
- Log level classification — WARN for retries/fallbacks

**Defer (v3+):**
- Circuit breaker — overkill for 50-200 users, adds complexity
- Frontend ErrorBoundary integration
- Error tracking aggregation (Sentry)
- Structured log sampling

### Architecture Approach

Layered architecture with clear boundaries: HTTP middleware (new: RequestID, Logging) -> Controllers (thin, parse/respond) -> Services (business logic, external client calls) -> Repositories (GORM) + External Clients (K8s, Prometheus, SSH, Redis).

New components: `pkg/apperrors` (core error type), `pkg/k8serrors` (K8s normalization), `pkg/exterrors` (Prometheus/SSH/Redis normalization), `middleware/requestid`, `middleware/logging`. Modify: `middleware/recovery`, `pkg/response`, all controllers, all services, repositories.

**Major components:**
1. `pkg/apperrors` — structured error type with layer, operation, message, cause, request ID, stack, details
2. `middleware/requestid` — generates/extracts X-Request-ID, sets in context and response header
3. `middleware/logging` — structured HTTP request logging with request ID, method, path, status, latency, caller
4. `pkg/k8serrors` / `pkg/exterrors` — external client error normalization with error type detection
5. `pkg/breaker` — circuit breaker (already exists, needs integration with external callers)

### Critical Pitfalls

1. **E1: Error message leaking** — 30+ controller locations expose `err.Error()` directly to clients. Prevention: never use `err.Error()` in response messages; log details server-side only.
2. **E2: Error context lost via `%v` instead of `%w`** — only 4 `fmt.Errorf %w` calls vs 220 error handling sites. Prevention: lint with `errorlint`, audit all `fmt.Errorf` calls.
3. **E4: Request ID not propagated** — no correlation ID across service/DB/K8s/logs. Prevention: middleware injects request ID into context, contextual logger extracts it.
4. **E7: External client errors not wrapped** — K8s/Prometheus/SSH/Redis errors returned as opaque types. Prevention: wrap all external calls with `*ExternalError` type.
5. **E10: Timeout deadlines not propagated** — `context.Background()` used in request paths instead of derived timeout context. Prevention: audit `context.Background()` usage in service layer.

## Implications for Roadmap

Based on research, a 4-phase approach is recommended, respecting dependency order and risk profile.

### Phase 1: Foundation — Error Infrastructure
**Rationale:** Pure additive changes with zero breaking risk. Sets up the core types and middleware that all other phases depend on.

**Delivers:**
- `pkg/apperrors` — structured error type with `Wrap()`, `NewExternalError()`, `NewNotFoundError()`, `WithRequestID()`, `WithDetail()`
- Enhanced `pkg/logger` — caller skip configuration, function key in logs
- `middleware/requestid` — request ID generation and propagation
- `middleware/logging` — structured HTTP request/response logging
- Updated `routes/router.go` — wires in new middleware

**Addresses:** Features 1-2 (Request ID, DomainError type), Pitfalls E2, E4

**Avoids:** E8 (no breaking changes), E2 (introduce proper `%w` wrapping from start)

---

### Phase 2: Response Layer — API Error Format
**Rationale:** Breaking change to response format but localized impact. All controllers must be updated to handle new `response.Error` signature.

**Delivers:**
- Updated `pkg/response` — adds `requestId` to Success/Error responses
- All ~15 controller files updated — extract request ID, pass to services, handle errors with structured logging
- Panic recovery middleware enhanced with request ID in logs

**Addresses:** Feature 3 (Unified Error Response), Feature 4 (Structured logging), Pitfalls E1, E3, E5

**Avoids:** E1 (generic messages to clients, raw errors only in logs)

**Research Flag:** This phase has breaking API changes. Need API compatibility testing plan before starting.

---

### Phase 3: Service Layer — External Client Wrappers
**Rationale:** External client errors (K8s, Prometheus, SSH, Redis) are the primary source of opaque errors. Wrapping them enables fault isolation in Phase 4.

**Delivers:**
- `pkg/k8serrors` — K8s client-go error normalization with error type detection
- `pkg/exterrors` — Prometheus/SSH/Redis error normalization
- `pkg/breaker` integration with external callers
- Service layer migration (~10 service files) — start with WorkloadService, ExecutionService

**Addresses:** Features 5-6 (External Client Normalization, Error Recovery), Pitfalls E7, E9, E10

**Avoids:** E7 (all external errors wrapped), E10 (timeout context propagation)

**Research Flag:** Need to test error normalization with actual K8s/Redis/Prometheus error responses.

---

### Phase 4: Repository Layer — Fault Isolation
**Rationale:** Lowest risk, lowest priority. Repository GORM errors are well-structured; circuit breaker is overkill for scale but provides graceful degradation.

**Delivers:**
- Repository methods — wrap GORM errors with `apperrors`
- Circuit breaker integration with `pkg/breaker`
- Graceful degradation responses — partial data when clusters unreachable
- Audit log error handling — log errors instead of silent drops

**Addresses:** Feature 7 (Log Level Classification), Pitfalls E11

**Skippable:** Circuit breaker can be deferred if Phase 3 shows external errors are properly wrapped and timeout contexts are propagated.

---

### Phase Ordering Rationale

- **Phase 1 before Phase 2**: Request ID middleware must exist before response can include request ID
- **Phase 2 before Phase 3**: Controllers need updated error handling before services can return structured errors
- **Phase 3 before Phase 4**: External client errors must be wrapped before circuit breaker can make decisions
- **No breaking changes until Phase 2**: All Phase 1 work is additive, allowing rollback
- **Circuit breaker deferrable**: Not needed at 50-200 user scale if timeouts are properly propagated

### Research Flags

**Needs research during planning:**
- **Phase 2**: API compatibility testing strategy — how to verify existing clients still work when response format changes
- **Phase 3**: Actual error response shapes from K8s/Redis/Prometheus — string-matching error detection may need refinement

**Standard patterns (skip research):**
- **Phase 1**: Go error wrapping, Zap configuration, Gin middleware — all well-documented
- **Phase 4 (partial)**: GORM error handling via `errors.Is(err, gorm.ErrRecordNotFound)`

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | Go 1.20+ standard library sufficient; Zap already in use; verified via Context7 |
| Features | HIGH | Based on Go/REST API industry standards; no speculation |
| Architecture | HIGH | Layered patterns well-established; circuit breaker optional |
| Pitfalls | HIGH | Codebase analysis of 220+ `if err != nil` patterns confirms issues |

**Overall confidence:** HIGH

### Gaps to Address

- **Context propagation audit**: Services currently don't accept `context.Context` uniformly. Phase 1 planning needs to scope which service methods require ctx migration.
- **Error code namespace**: STACK.md and ARCHITECTURE.md have slight naming differences (`ErrCodeK8sNotFound` vs `ErrCodeK8sNotFound`). Need to align before Phase 1.
- **Frontend ErrorBoundary**: Not covered in research. May need separate spike if frontend error handling is required for v2.0.

## Sources

### Primary (HIGH confidence)
- Context7 `/uber-go/zap` — Zap caller skip, function key, production config
- Context7 `/gin-gonic/gin` — Gin middleware context, recovery patterns
- Context7 `/golang/go` — Go errors.Is, errors.As, fmt.Errorf %w
- Go 1.20+ standard library `errors` package documentation
- Kubernetes client-go error handling patterns (official documentation)

### Secondary (MEDIUM confidence)
- Context7 `/cockroachdb/errors` — alternative error handling (not needed)
- Existing codebase analysis (220+ error patterns, 4 %w calls, 30+ error leaking locations)

### Codebase Sources Analyzed
- `controllers/workload_controller.go` — error leaking via `err.Error()`
- `controllers/menu_controller.go` — raw `err.Error()` in responses
- `services/workload_service.go` — 28 error wrapping patterns
- `pkg/monitoring/prometheus.go` — raw errors without wrapping
- `middleware/recovery.go` — panic recovery without cleanup
- `pkg/logger/logger.go` — global logger without request context

---
*Research completed: 2026-05-08*
*Ready for roadmap: yes*
