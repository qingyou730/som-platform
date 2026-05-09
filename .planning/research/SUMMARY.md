# Project Research Summary

**Project:** SOM-Platform v2.1
**Domain:** Kubernetes Operations Platform + Monitoring + Automation
**Researched:** 2026-05-09
**Confidence:** MEDIUM

## Executive Summary

The v2.1 milestone adds four distinct feature groups to SOM-Platform: K8s resource detail pages with write actions, Prometheus alert rule CRUD, execution history enhancement, and real-time dashboard statistics. Research confirms **no new backend libraries are required** -- existing `client-go v0.32.0`, `Zap`, `Redis`, and `GORM` cover all v2.1 needs. The frontend requires only existing TanStack Query v5 + Zustand v5 patterns with no new packages.

The recommended approach follows the existing Gin MVC backend pattern and React SPA frontend pattern already established in the codebase. K8s write operations (scale/restart/delete) extend `WorkloadService` with proper optimistic locking via `resourceVersion`. Dashboard stats require a new `DashboardService` with Redis caching (60s TTL) to avoid polling overload. Prometheus alert rules follow the proven `PrometheusConfigService` pattern with PromQL validation before save. Critical pitfalls include K8s race conditions (K1), missing delete confirmations (K2), Prometheus rule validation (P1), execution history N+1 queries (E1/E2), and dashboard polling overload (D1) -- all preventable with standard patterns documented in PITFALLS.md.

## Key Findings

### Recommended Stack

No new libraries required. Existing stack covers all v2.1 requirements.

**Core technologies:**
- `client-go v0.32.0` -- K8s operations (Get, Watch, Patch, Scale, Delete) -- already in use, no upgrade needed
- `coder/websocket v1.8.14` -- existing WebSocket support for execution logs
- SSE (built-in Gin streaming) -- simpler than WebSocket for dashboard one-way stats推送
- `prometheus/client_golang v1.14+` -- **optional**, existing custom HTTP client in `pkg/monitoring/prometheus.go` suffices for read-only rule queries
- Redis (`go-redis/v9`) -- existing for session, add dashboard presence tracking

**Frontend -- no new packages needed:**
- TanStack Query v5 with `refetchInterval` for dashboard polling
- Zustand v5 for state management
- Ant Design v5 for UI components

### Expected Features

**Must have (table stakes):**
- K8s Service detail page -- completes the "四件套" (Deployment/Pod/HPA/Service), users expect all four
- K8s Deployment scale operation -- most common K8s write operation, verified in existing HPADetailPage patterns
- Prometheus alert rule list view -- "能看到" requirement before "能修改"
- Dashboard real stats from API -- replace hardcoded 0 values that make platform look broken

**Should have (competitive):**
- K8s resource delete with confirmation modal -- prevents accidents, expected in production tools
- Prometheus alert rule Create/Edit/Delete -- full CRUD after list view validated
- Execution history filtering -- date range, status, script name filters for 100+ records
- Dashboard online user presence -- real-time feel with Redis TTL-based tracking

**Defer (v3+):**
- Alert rule preview/testing (Prometheus query API integration, HIGH complexity)
- Execution history retry (complex parameter preservation)
- Execution history statistics aggregation (requires async job queue)
- K8s YAML online editor (anti-pattern -- use kubectl for edits)

### Architecture Approach

v2.1 follows the existing Gin MVC backend and React SPA frontend patterns without introducing new architectural concepts. Four new services emerge: `DashboardService` (stats + Redis presence), `AlertRuleService` (Prometheus rule CRUD), and extensions to `WorkloadService` (scale/restart/delete). Frontend adds TanStack Query hooks (`useDashboardStats`, `useAlertRules`) and detail pages (ServiceDetailPage, AlertRulesPage).

**Major components:**
1. **WorkloadService** (MODIFIED) -- K8s write operations: ScaleDeployment, RestartDeployment, DeleteDeployment/Service/Pod
2. **AlertRuleService** (NEW) -- Alert rule CRUD with PromQL validation, Prometheus API sync
3. **DashboardService** (NEW) -- Stats aggregation with Redis presence tracking
4. **Frontend hooks** (NEW) -- useDashboardStats (60s polling), useAlertRules (CRUD), k8s action mutations with optimistic UI

### Critical Pitfalls

1. **K1: K8s write ops without optimistic locking** -- concurrent scale requests cause race conditions. Always use `resourceVersion` in PATCH, retry on HTTP 409 Conflict.
2. **K2: K8s delete without confirmation** -- accidental production deletions. Require confirmation modal with resource name typing.
3. **P1: Prometheus rule changes break Prometheus** -- malformed PromQL causes reload failure. Validate syntax before save, never directly modify Prometheus rule files.
4. **E1: Execution history query performance** -- missing composite indexes on `(created_at, status)`, `(script_id)`, `(created_by)` causes UI freeze at 10k+ rows.
5. **E2: Execution history N+1 query problem** -- `WithHostNames` makes separate DB call per execution row. Use batch `WHERE id IN (?,?)` query.
6. **D1: Dashboard polling overload** -- 4 stats x 50 users = 200 requests/min without caching. Redis cache with 60s TTL required.

## Implications for Roadmap

Based on research, four-phase structure recommended:

### Phase 1: K8s Detail Pages + Actions
**Rationale:** Most critical table stakes feature, requires careful optimistic locking implementation. Completion unblocks full K8s operational capability.

**Delivers:** Service detail page, Deployment scale/restart/delete, Pod delete, Service delete -- all with confirmation modals and optimistic locking.

**Addresses:** K8s Service detail page, K8s resource operations from FEATURES.md

**Avoids:** K1 (resourceVersion + retry), K2 (confirmation modals)

### Phase 2: Dashboard Enhancement
**Rationale:** Independent of other phases, provides early visible value (real numbers vs hardcoded 0). Foundation for future presence features.

**Delivers:** `/dashboard/stats` API endpoint with Redis presence tracking, DashboardPage with real data, 60s polling via TanStack Query.

**Addresses:** Dashboard real stats from FEATURES.md

**Avoids:** D1 (Redis cache with TTL), D1 (staleTime 0 + refetchInterval 60000)

### Phase 3: Prometheus Alert Rules
**Rationale:** Follows Dashboard phase pattern (new service + controller + routes). Alert rules are read-only list initially, full CRUD in v2.x after validation.

**Delivers:** AlertRule model, AlertRuleService, AlertRuleController, `/monitoring/rules` CRUD routes, AlertRulesPage with list/create/edit/delete.

**Addresses:** Prometheus alert rule list + CRUD from FEATURES.md

**Avoids:** P1 (PromQL validation before save, dry-run if available)

### Phase 4: Execution History Enhancement
**Rationale:** Smallest change, can run parallel to Phase 3. Filter UI additions follow existing ExecutionsPage pattern.

**Delivers:** Filter parameters on ListExecutions API (status, scriptId, dateFrom, dateTo), updated ExecutionsPage with filter controls, N+1 query fix with batch host lookup.

**Addresses:** Execution history filtering from FEATURES.md

**Avoids:** E1 (add composite indexes), E2 (batch host name lookup with IN clause)

### Phase Ordering Rationale

- **Phase 1 first:** K8s operations are most complex (race conditions, optimistic locking) and most valuable to users. Build this carefully.
- **Phase 2 second:** Independent backend change that delivers visible platform improvement quickly. No dependencies.
- **Phase 3-4 parallelizable:** Alert Rules and Execution History share no code. Can develop concurrently after Phase 2.
- **Dependency note:** K8s actions (Phase 1) requires no Phase 2-4 code, so backend/frontend can split differently if needed.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (K8s Actions):** Complex integration with K8s API, may need `/gsd-research-phase` for specific action patterns (e.g., HPA scale vs Deployment scale differences)
- **Phase 3 (Alert Rules):** Prometheus rule sync mechanism (ConfigMap vs API) needs validation against actual Prometheus Operator setup

Phases with standard patterns (skip research-phase):
- **Phase 2 (Dashboard):** Redis presence + aggregation queries are well-documented, existing patterns in codebase
- **Phase 4 (Execution History):** Filter UI + query optimization are straightforward extensions

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All v2.1 features extend existing libraries without new dependencies |
| Features | MEDIUM | Based on codebase analysis + competitor comparison, not user research |
| Architecture | HIGH | Direct extension of proven MVC + SPA patterns, build order well-reasoned |
| Pitfalls | MEDIUM | Based on codebase analysis + common patterns, some pitfalls need scale to manifest |

**Overall confidence:** MEDIUM

### Gaps to Address

- **Prometheus Operator compatibility:** Research assumes PrometheusRule CRD available in cluster. Needs validation against actual K8s cluster configuration.
- **Online presence tracking scale:** Redis SCAN for "online:*" keys works at 50-200 users but may need ZADD optimization at higher scale.
- **User validation of feature priorities:** Feature priorities based on "table stakes vs differentiators" logic, not direct user feedback. PM validation recommended before Phase 3-4 order lock.

## Sources

### Primary (HIGH confidence)
- Existing codebase analysis: `services/workload_service.go`, `services/execution_svc.go`, `pkg/monitoring/prometheus.go`, `go.mod`
- K8s client-go patterns: Context7 library (kubernetes/client-go, prometheus/client_golang)
- TanStack Query patterns: Official documentation for optimistic updates and refetchInterval

### Secondary (MEDIUM confidence)
- Feature landscape: Codebase patterns + competitor analysis (阿里云 ACK, 腾讯云 TKE)
- Pitfall patterns: Common K8s/Prometheus/dashboard pitfalls from community knowledge
- Architecture patterns: Proven MVC + SPA patterns already in project

### Tertiary (LOW confidence)
- Scaling considerations: Redis presence tracking approach not validated under load
- Feature prioritization: Based on logic rather than user research, needs PM validation

---
*Research completed: 2026-05-09*
*Ready for roadmap: yes*
