# Pitfalls Research

**Domain:** v2.1 K8s Detail Pages + Prometheus Alert Rules + Execution History + Dashboard Enhancement
**Researched:** 2026-05-09
**Confidence:** MEDIUM

Based on codebase analysis of existing patterns in `services/workload_service.go`, `services/execution_svc.go`, `services/alert_service.go`, and common K8s/Prometheus/real-time dashboard pitfalls.

---

## Critical Pitfalls

### Pitfall K1: K8s Write Operations Without Optimistic Locking

**What goes wrong:**
Concurrent users or rapid UI clicks trigger multiple K8s API operations (scale, restart, delete) on the same resource. One operation overwrites another, causing unexpected state (e.g., deployment scaled to 3 instead of 5 because two "set to 5" requests raced).

**Why it happens:**
K8s resources have a `metadata.resourceVersion` field for optimistic concurrency control. If the platform doesn't send the correct `resourceVersion` on update PATCH requests, K8s accepts the first writer and rejects subsequent ones with a conflict error. Or worse, if validation is loose, later writes silently win.

**How to avoid:**
- Always fetch the latest resource version before performing write operations
- Use `resourceVersion` in PATCH requests
- Implement retry logic with re-fetch on conflict errors (409 HTTP status)
- Disable UI buttons during pending operations to prevent double-submit

**Warning signs:**
- K8s API returns `Conflict` errors (HTTP 409)
- Users report "I set it to 5 but it shows 3"
- Deployment/HPA reconciliation loops

**Phase to address:**
K8s Detail Pages phase — implement optimistic locking before any write operations

---

### Pitfall K2: K8s Delete Operations Without Confirmation

**What goes wrong:**
User clicks "Delete" button on a Deployment, Service, or Pod. K8s deletes the resource immediately. No confirmation dialog, no undo capability. Production service goes down.

**Why it happens:**
Destructive operations (delete, scale-to-zero) don't have confirmation steps. `Delete` button triggers API call directly. No soft-delete or recovery mechanism.

**How to avoid:**
- Always require confirmation modal for delete operations
- Show resource name in confirmation text ("Type 'my-deployment' to confirm")
- Implement soft-delete where possible (mark for deletion, actually delete after grace period)
- Log all delete operations to audit trail
- Consider implementing a "Recycle Bin" for K8s resources

**Warning signs:**
- Audit log shows unexpected deletions
- Users report "I accidentally deleted X"
- Incident reports mention "deleted by platform"

**Phase to address:**
K8s Detail Pages phase — add confirmation dialogs before any destructive operation

---

### Pitfall P1: Prometheus Alert Rule Changes Affect Running Prometheus

**What goes wrong:**
Editing alert rules through the platform's CRUD API directly modifies Prometheus rule files or pushes to the Prometheus API without proper validation. Bad rule syntax causes Prometheus to fail to reload, silencing all alerts.

**Why it happens:**
Prometheus alert rules require specific YAML structure with correct PromQL. If the platform doesn't validate rule syntax before saving, malformed rules cause `/-/reload` endpoint failures or Prometheus crash.

**Current state:**
`services/alert_service.go` only handles alertmanager webhooks (receiving firing/resolved alerts). There's no alert rule CRUD yet. The `models/alert.go` stores alert instances, not rule definitions.

**How to avoid:**
- Validate PromQL syntax server-side before saving rules
- Implement dry-run capability (if available in Prometheus API)
- Never directly modify Prometheus rule files in production
- Store rules in platform DB, sync to Prometheus via ConfigMap/Secret or API

**Warning signs:**
- Prometheus pod logs show rule reload errors
- Alerts stop firing unexpectedly
- `/-/status` shows failed rule evaluations

**Phase to address:**
Prometheus Alert Rules CRUD phase — validate before save, use proper sync mechanism

---

### Pitfall E1: Execution History Query Performance Degradation

**What goes wrong:**
Execution history table grows unbounded. Queries without proper indexes freeze the UI when viewing history with thousands of records.

**Why it happens:**
The `executions` table lacks composite indexes on `(created_at, status)`, `(script_id)`, `(created_by)`. As table grows to 10k+ rows, pagination queries become slow.

**Current state:**
```go
// ListExecutions in execution_svc.go uses simple query
query := s.db.Model(&models.Execution{})
query.Count(&total)
offset := (page - 1) * pageSize
query.Preload("Script").Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&executions)
```

**How to avoid:**
- Add composite indexes: `idx_executions_created_at_status`, `idx_executions_script_id`, `idx_executions_created_by`
- Implement pagination at API level (already done with `PaginatedResponse[T]`)
- Consider archiving executions older than 90 days to a separate table
- Add LIMIT to all queries, never return unbounded results

**Warning signs:**
- Execution history page takes >2 seconds to load
- `EXPLAIN` shows full table scans
- MySQL CPU spikes during history queries

**Phase to address:**
Execution History Enhancement phase — add indexes and pagination optimization

---

### Pitfall E2: Execution History N+1 Query Problem

**What goes wrong:**
Execution history list shows script name, host names. For each execution row, separate queries fetch Script and Host records. 20 rows = 1 + 20 + 20 queries for hosts.

**Why it happens:**
`ListExecutions` uses `Preload("Script")` but `WithHostNames` in `ExecutionResponse` makes separate DB calls per execution:

```go
// Each execution calls WithHostNames separately
for i, exec := range executions {
    resp := exec.ToResponse()
    if err := resp.WithHostNames(s.db); err != nil {  // N+1 query!
        return nil, 0, err
    }
}
```

**How to avoid:**
- Use `Preload` with join or batch query for host names
- Create a dedicated response struct that batches host lookups
- Use `IN` clause with all host IDs at once

**Warning signs:**
- Execution history page makes 50+ DB queries per load
- Page load time >1 second with 20 rows
- Query count increases linearly with displayed rows

**Phase to address:**
Execution History Enhancement phase — optimize host name lookups with batch queries

---

### Pitfall D1: Dashboard Polling Overload

**What goes wrong:**
Dashboard with 4 stat cards each polling every minute creates 4 requests/min per user. With 50 users, that's 200 requests/min to backend. Combined with inefficient queries, this overloads the database.

**Why it happens:**
Each statistic (online users, active roles, audit logs, monitoring nodes) makes separate DB or API calls. No caching, no request deduplication.

**Current state:**
`DashboardPage.tsx` shows hardcoded 0 values — no real data fetching yet:
```tsx
<Card><Statistic title="在线用户" value={0} prefix={<UserOutlined />} /></Card>
<Card><Statistic title="活跃角色" value={0} prefix={<SafetyOutlined />} /></Card>
```

**How to avoid:**
- Cache dashboard stats in Redis with 60-second TTL
- Return all stats in a single API endpoint (`GET /dashboard/stats`)
- Use `If-Modified-Since` headers to skip unchanged data
- Consider WebSocket updates for truly real-time stats instead of polling

**Warning signs:**
- Dashboard API latency >500ms
- Database CPU usage correlates with dashboard visits
- `show processlist` reveals many similar concurrent queries

**Phase to address:**
Dashboard Enhancement phase — implement caching before adding more stats

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip `resourceVersion` on K8s PATCH | Simpler code | Race conditions, data corruption | Never in production |
| Skip Prometheus rule validation | Faster feature delivery | Prometheus reload failures | Never, always validate |
| No index on execution history | Avoid migration complexity | Query degradation at scale | Only in MVP with <100 records |
| Hardcoded poll interval | Works initially | Wastes resources, slow updates | Only in initial prototype |
| Direct K8s delete without confirmation | Faster UI | Accidental deletions | Never |
| N+1 queries for host names | Simple code | Database overload at scale | Only with <10 executions |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|-----------------|
| K8s client-go | Not handling context timeouts | Always wrap calls with `context.WithTimeout` |
| K8s client-go | Ignoring error types from `apperrors.NormalizeK8sError` | Handle specific K8s errors (NotFound, Forbidden, etc.) |
| K8s client-go | ServerVersion() doesn't accept context | Already documented in workload_service.go:94-100 |
| Prometheus AlertManager API | Not handling AlertManager silence conflicts | Check if alert is silenced before firing |
| Redis cache | Cache stampede on expired keys | Use singleflight or lock on cache miss |
| MySQL | Sequential host name lookups | Batch with `WHERE id IN (?,?)` |
| MySQL | GORM AutoMigrate doesn't add indexes | Create explicit migration files for indexes |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Unbounded execution history query | UI freezes with 10k+ records | Always use pagination with LIMIT | >1000 executions |
| Dashboard stats without cache | Database CPU spike on dashboard visit | Redis cache with TTL | >10 concurrent users |
| K8s list without limit | Memory exhaustion in pod | Always set Limit on ListOptions | Large clusters |
| Host name lookup per row | N+1 query explosion | Batch lookup with IN clause | >20 executions displayed |
| K8s detail page fetches too much | Slow page load | Fetch only what's needed for detail view | Large namespaces |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| K8s write ops without RBAC check | Users can modify production resources | Check Casbin policy before K8s operation |
| Prometheus rule write access | Malicious user creates rule to extract data | Require admin role for alert rule CRUD |
| Execution history exposure | Users see other users' executions | Filter by `created_by` in queries |
| Dashboard stats exposure | Online user count reveals internal headcount | Aggregate stats, don't expose raw user list |
| K8s resource deletion without audit | No accountability for deletions | Log all delete operations to audit_log table |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Loading spinner only, no skeleton | Page looks broken during load | Use Ant Design Skeleton component |
| Error shows raw K8s message | Confusing Chinese users | Map K8s errors to user-friendly Chinese messages |
| No empty state design | Users think feature is broken | Show empty state with guidance |
| Operations succeed but UI doesn't update | User clicks again, causing duplicate | Use React Query invalidation to refresh |
| No operation feedback (scaling...) | User doesn't know something is happening | Show progress indicator in button |
| Dashboard stats show 0 after load | User thinks feature is broken | Show "加载中..." or skeleton while fetching |

## "Looks Done But Isn't" Checklist

- [ ] **K8s Detail Pages:** Often missing restart/rollback actions — verify all 4 operations (view, restart, scale, delete) are implemented
- [ ] **K8s Detail Pages:** Often missing error handling when K8s API returns 409 Conflict — verify retry logic
- [ ] **K8s Detail Pages:** Often missing resourceVersion in PATCH — verify optimistic locking implemented
- [ ] **Prometheus Alert Rules:** Often missing rule syntax validation — verify PromQL validation before save
- [ ] **Prometheus Alert Rules:** Often missing the sync mechanism to actual Prometheus — verify rules reach Prometheus
- [ ] **Execution History:** Often missing host names display — verify WithHostNames is called and works
- [ ] **Execution History:** Often missing index on created_at — verify performance at 1000+ records
- [ ] **Execution History:** Often N+1 queries — verify batch host lookup with IN clause
- [ ] **Dashboard:** Often returns hardcoded 0 — verify API returns actual computed values
- [ ] **Dashboard:** Often missing cache — verify Redis caching implemented
- [ ] **All Detail Pages:** Often missing confirmation dialogs for destructive actions

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| K8s delete accident | HIGH | Restore from K8s YAML backup, recreate resource definition in platform |
| Prometheus bad rule | MEDIUM | Roll back rule via git if stored in repo, or manually fix via Prometheus UI |
| Execution history N+1 performance | LOW | Add batch lookup query, no data recovery needed |
| Dashboard cache corruption | LOW | Clear Redis cache key, next request rebuilds |
| Execution history missing records | HIGH | Debug Create call, check if transactions were committed |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| K1: K8s write ops without optimistic locking | K8s Detail Pages - Phase 1 | Check all write ops use resourceVersion and handle 409 |
| K2: Delete without confirmation | K8s Detail Pages - Phase 1 | All delete buttons have confirmation modal |
| P1: Prometheus rule validation | Alert Rules CRUD - Phase 1 | Unit test with invalid PromQL, verify rejection |
| E1: Execution history indexes | Execution History - Phase 1 | `SHOW INDEX FROM executions` has idx on created_at |
| E2: Execution history N+1 queries | Execution History - Phase 1 | Query count <10 for 20 rows, use EXPLAIN |
| D1: Dashboard polling overload | Dashboard - Phase 1 | Redis cache hit rate >80%, single endpoint |

---

## Phase-Specific Warnings

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| **K8s Detail Pages: Write Ops** | K1: Race conditions on concurrent scale/restart | Use resourceVersion, retry on 409 |
| **K8s Detail Pages: Delete** | K2: Accidental deletion | Confirmation modal, audit logging |
| **Alert Rules CRUD** | P1: Bad rule syntax breaks Prometheus | Validate PromQL before save, dry-run |
| **Execution History** | E1: Missing indexes cause slow queries | Add migration for composite indexes |
| **Execution History** | E2: N+1 host name lookups | Batch query with IN clause |
| **Dashboard Stats** | D1: Polling causes DB overload | Redis cache with 60s TTL |

---

## Sources

**Confidence: MEDIUM** — Based on:
- Codebase analysis of existing patterns
- Known K8s client-go pitfalls (context timeout handling, resourceVersion)
- Common Prometheus alert rule management issues
- Real-time dashboard caching best practices
- Debug file: `.planning/debug/execution-history-no-records-displayed.resolved.md`

**Key files analyzed:**
- `services/workload_service.go` — K8s operations, context handling patterns
- `services/execution_svc.go` — N+1 query issue in `WithHostNames`
- `services/alert_service.go` — Alert handling (not rule CRUD yet)
- `models/alert.go` — Alert model structure
- `models/execution.go` — Execution model, indexes not defined
- `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` — Existing detail page pattern
- `frontend/src/pages/DashboardPage.tsx` — Hardcoded 0 values, needs real data
- `frontend/src/pages/Operations/ExecutionsPage.tsx` — Execution history display

---
*Pitfalls research for: SOM-Platform v2.1 milestone features*
*Researched: 2026-05-09*
