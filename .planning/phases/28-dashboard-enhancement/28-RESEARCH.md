# Phase 28: 仪表盘增强 - Research

**Researched:** 2026-05-11
**Domain:** Dashboard data display with Redis caching, online user tracking, execution statistics
**Confidence:** HIGH

## Summary

Phase 28 replaces hardcoded `value={0}` on 4 dashboard stat cards with real data from Redis-cached backend APIs. Online users are tracked via Redis Sorted Set (`users:online`) updated by a new `OnlineTracker` middleware on every API request. Each metric has an independent TTL (30s for online users, 5min for active roles/monitoring nodes, 60s for execution stats) and its own `/api/dashboard/*` endpoint. Frontend uses TanStack Query `refetchInterval: 60000` per card.

**Primary recommendation:** Implement 4 independent backend endpoints under `/api/dashboard/`, a new `OnlineTracker` middleware, a `DashboardService` with Redis caching, and wire each frontend card to its own TanStack Query.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Use Redis Sorted Set `users:online` with user_id as member and Unix timestamp as score
- **D-02:** Online threshold is 10 minutes — `ZCOUNT users:online <now-600> <now>`
- **D-03:** New `OnlineTracker` middleware (separate from AuditLog) updates last_seen on every request
- **D-04:** Multiple independent endpoints, not a single aggregate endpoint
- **D-05:** Frontend uses `refetchInterval: 60000` (60s) per TanStack Query
- **D-06:** Independent TTLs per metric: online users 30s, active roles 5min, monitoring nodes 5min, execution stats 60s
- **D-07:** Cache key prefix `dashboard:` (e.g., `dashboard:online_users`)
- **D-08:** Active roles = `COUNT(DISTINCT users.role_id)` from today's AuditLog non-GET actions
- **D-09:** Success rate = `success / (success + failed + partial + cancelled) * 100%`, excludes pending/running
- **D-10:** Today's execution count = all executions 00:00~now excluding pending

### Claude's Discretion

- How to structure the `DashboardService` (single service vs separate services per metric)
- Goroutine cleanup strategy for expired users (background ticker vs lazy cleanup)
- Frontend component structure (single `DashboardPage.tsx` update vs split into sub-components)
- Monitoring nodes count source (use existing `PrometheusClient.GetInstances()` which queries `up{job=~"node-exporter.*"}`)

### Deferred Ideas

None.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Online user tracking | Backend middleware | Redis | Every API request updates `users:online` Sorted Set |
| Active roles count | Backend API + DB | Redis cache | Query AuditLog + User join, cache 5min |
| Monitoring nodes count | Backend API + Prometheus | Redis cache | Query Prometheus `up{job=~"node-exporter.*"}`, cache 5min |
| Execution stats | Backend API + DB | Redis cache | Query executions table, cache 60s |
| Dashboard frontend | Frontend SPA | — | TanStack Query polls 4 endpoints independently |
| OnlineTracker middleware | Backend | — | Runs on all authenticated routes |

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DASH-01 | Dashboard shows current online user count (refresh every minute) | Redis Sorted Set `ZCOUNT`, TTL 30s |
| DASH-02 | Online user tracking via Redis, update last_seen on every API request | OnlineTracker middleware + ZADD on each request |
| DASH-03 | Active roles count (distinct roles with today's AuditLog non-GET actions) | SQL: `COUNT(DISTINCT users.role_id)` JOIN audit_logs |
| DASH-04 | Monitoring nodes count (Prometheus targets) | `PrometheusClient.GetInstances()` → `up{job=~"node-exporter.*"}` |
| DASH-05 | Today's execution count + success rate | SQL count + success rate formula per D-09 |
| DASH-06 | Dashboard data via Redis cache (60s TTL — overridden per metric per D-06) | Independent TTLs per metric |
| DASH-07 | All cards show real data (replace `value={0}`) | Frontend API integration + TanStack Query |
| DASH-08 | TanStack Query `refetchInterval: 60000` for polling | UI-SPEC Data Refresh Contract |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `github.com/redis/go-redis/v9` | v9.x | Redis client, Sorted Set commands | Already used in `pubsub_service.go` and `execution_svc.go` |
| `github.com/gin-gonic/gin` | v1.10.x | HTTP framework + middleware | Project standard |
| `gorm.io/gorm` | latest | DB ORM for execution stats query | Project standard |

### Frontend
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@tanstack/react-query` | v5.x | Data fetching + caching + polling | Already used in Phase 27 K8s list page |
| `antd` | v5.x | Card, Statistic, Skeleton components | Project standard |
| `tailwindcss` | v4.x | Responsive grid layout | Project standard |

**No new packages required** — all dependencies already in project.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Browser (React SPA)                         │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────┐│
│  │ OnlineUsers  │  │ ActiveRoles  │  │ ExecStats    │  │Nodes    ││
│  │ Statistic   │  │ Statistic    │  │ Statistic    │  │Statistic││
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └────┬────┘│
│         │                 │                  │               │    │
│         └─────────────────┼──────────────────┼───────────────┘    │
│                           │ TanStack Query   │                     │
│                      ┌────▼─────────────────▼────┐                │
│                      │    DashboardPage.tsx       │                │
│                      │  4 independent useQuery()  │                │
│                      │  refetchInterval: 60000    │                │
│                      └────────────┬──────────────┘                │
└────────────────────────────────────┼────────────────────────────────┘
                                     │ HTTP /api/dashboard/*
                         ┌───────────▼───────────────┐
                         │    Gin Router (/api/v1)    │
                         │  OnlineTracker middleware │
                         └───────────┬───────────────┘
                                     │ Middleware chain
                         ┌───────────▼───────────────┐
                         │  OnlineTracker middleware  │
                         │  ZADD users:online <ts>    │
                         │  <user_id> (async goroutine)│
                         └───────────┬───────────────┘
                                     │
                    ┌─────────────────┼────────────────────────────────┐
                    │                │                                 │
         ┌──────────▼──────┐  ┌─────▼──────────┐  ┌──────────────┐ │
         │ /dashboard/     │  │ /dashboard/     │  │ /dashboard/  │ │
         │ online-users    │  │ active-roles    │  │ exec-stats   │ │
         │ returns: int    │  │ returns: int     │  │ returns:     │ │
         │ (online count)   │  │ (role count)     │  │ {count,rate} │ │
         └────────┬────────┘  └────────┬────────┘  └──────┬───────┘ │
                  │                     │                    │          │
    ┌─────────────▼─────────┐  ┌────────▼────────┐  ┌───────▼───────┐│
    │ DashboardService      │  │ DashboardService │  │ DashboardSvc  ││
    │ getOnlineUsers()      │  │ getActiveRoles() │  │ getExecStats()││
    │   Redis ZCOUNT        │  │   SQL query      │  │   SQL query   ││
    │   TTL: 30s            │  │   TTL: 5min      │  │   TTL: 60s    ││
    └───────────────────────┘  └──────────────────┘  └───────────────┘│
    ┌─────────────────────────────────────────────────────────────────────┐
    │                         Redis                                      │
    │  users:online (Sorted Set)  │  dashboard:online_users (String)     │
    │  dashboard:active_roles     │  dashboard:exec_stats               │
    │  dashboard:monitoring_nodes │                                     │
    └─────────────────────────────────────────────────────────────────────┘
    ┌─────────────────────────────────────────────────────────────────────┐
    │                         MySQL                                       │
    │  executions table  │  audit_logs table  │  users table            │
    │  (exec stats SQL)   │  (active roles)    │  (role join)            │
    └─────────────────────────────────────────────────────────────────────┘
```

### Recommended Project Structure

```
middleware/
└── online_tracker.go      # NEW: OnlineTracker middleware

services/
├── dashboard_svc.go        # NEW: DashboardService with all 4 metric methods
└── pubsub_service.go       # EXISTING: reference for Redis patterns

controllers/
└── dashboard_controller.go # NEW: DashboardController with 4 handlers

routes/
├── dashboard_routes.go     # NEW: RegisterDashboardRoutes
└── router.go               # MODIFY: add OnlineTracker middleware + dashboard routes

frontend/src/
├── api/
│   └── dashboard.ts        # NEW: dashboard API client with 4 endpoints
└── pages/
    └── DashboardPage.tsx   # MODIFY: replace value={0} with real data
```

### Pattern 1: Async Redis Sorted Set Update in Middleware

**What:** `OnlineTracker` middleware uses goroutine to `ZADD` without blocking the request chain.

**When to use:** When a middleware action (like updating last_seen) is fire-and-forget and must not affect response latency.

**Source:** Pattern established in `middleware/audit.go` lines 34-65 — goroutine defers DB write.

**Example:**
```go
// middleware/online_tracker.go
func OnlineTracker(rdb *redis.Client) gin.HandlerFunc {
    return func(c *gin.Context) {
        c.Next()
        go func() {
            userId, _ := c.Get("userId")
            if uid, ok := userId.(uint); ok {
                ctx := context.Background()
                now := time.Now().Unix()
                rdb.ZAdd(ctx, "users:online", redis.Z{Score: float64(now), Member: fmt.Sprintf("%d", uid)})
            }
        }()
    }()
}
```

### Anti-Patterns to Avoid

- **Do NOT use `sync.Map` for online tracking** — Redis Sorted Set is the standard for time-expiring membership; `sync.Map` is in-process only and resets on restart.
- **Do NOT block the API response to update online status** — always use goroutine for the ZADD call.
- **Do NOT use a single aggregate `/api/dashboard/all` endpoint** — contradicts D-04 decision; each card should independently poll its own endpoint.
- **Do NOT use uniform 60s TTL for all metrics** — D-06 specifies independent TTLs per metric.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Online user expiry detection | Manual loop to remove stale entries | `ZREMRANGEBYSCORE users:online 0 <now-600>` in background goroutine | Automatic and O(n) efficient |
| Execution success rate formula | Build custom aggregation | Direct SQL with GORM raw query | D-09 formula is well-defined, raw SQL avoids ORM overhead |
| Prometheus target discovery | Build custom HTTP client | Reuse `PrometheusClient.GetInstances()` | Already implemented, queries `up{job=~"node-exporter.*"}` |

## Runtime State Inventory

> This is not a rename/refactor/migration phase — no runtime state inventory required.

Step 2.5: SKIPPED (not a rename/refactor/migration phase).

## Common Pitfalls

### Pitfall 1: Online user count shows stale data due to cache-key collision
**What goes wrong:** If all metrics share a single cache key like `dashboard:stats`, one metric's TTL refresh invalidates another's cached value.
**Why it happens:** D-07 requires `dashboard:` prefix but individual keys like `dashboard:online_users` must be distinct per metric.
**How to avoid:** Use 4 distinct cache keys: `dashboard:online_users`, `dashboard:active_roles`, `dashboard:monitoring_nodes`, `dashboard:exec_stats`.
**Warning signs:** Frontend shows mismatched data across cards after one card updates.

### Pitfall 2: Redis goroutine outlives request context
**What goes wrong:** If the goroutine captures `c.Request.Context()`, it may be cancelled before ZADD completes.
**Why it happens:** Middleware goroutine shares request context; context cancels when response is sent.
**How to avoid:** Use `context.Background()` for the goroutine's Redis operation, as shown in audit.go pattern.
**Warning signs:** Online users count drops to 0 intermittently.

### Pitfall 3: Execution statistics includes pending/running in denominator
**What goes wrong:** Success rate calculation includes `pending` and `running` executions in the total, lowering the percentage.
**Why it happens:** D-09 explicitly excludes `pending` and `running` from the denominator.
**How to avoid:** SQL filter: `status IN ('success', 'failed', 'partial', 'cancelled')` only.
**Warning signs:** Success rate shows 0% when executions are all pending.

### Pitfall 4: Active roles SQL is slow without index on `audit_logs.created_at`
**What goes wrong:** The active roles query filters by `DATE(audit_logs.created_at) = CURDATE()`; if no index exists, full table scan.
**Why it happens:** `audit_logs` may only have index on `user_id`, not on `created_at`.
**How to avoid:** The query is `COUNT(DISTINCT users.role_id) FROM audit_logs JOIN users` with a date filter — verify index on `audit_logs.created_at`. If missing, this is an EXEC-06 candidate for Phase 30, not a DASH-03 blocker (graceful degradation: query works but is slower).

## Code Examples

### Redis Sorted Set — Online User Tracking

```go
// GetOnlineUsers returns count of users active in the last 10 minutes
func (s *DashboardService) GetOnlineUsers(ctx context.Context) (int64, error) {
    cacheKey := "dashboard:online_users"
    if val, err := s.redis.Get(ctx, cacheKey).Int64(); err == nil {
        return val, nil
    }

    now := time.Now().Unix()
    tenMinAgo := now - 600
    count, err := s.redis.ZCount(ctx, "users:online", fmt.Sprintf("%d", tenMinAgo), fmt.Sprintf("%d", now)).Result()
    if err != nil {
        return 0, err
    }

    s.redis.Set(ctx, cacheKey, count, 30*time.Second)
    return count, nil
}
```

### Active Roles SQL Query

```go
// GetActiveRoles returns count of distinct roles with activity today (non-GET)
func (s *DashboardService) GetActiveRoles(ctx context.Context) (int64, error) {
    cacheKey := "dashboard:active_roles"
    if val, err := s.redis.Get(ctx, cacheKey).Int64(); err == nil {
        return val, nil
    }

    var count int64
    err := s.db.Raw(`
        SELECT COUNT(DISTINCT users.role_id)
        FROM audit_logs
        JOIN users ON audit_logs.user_id = users.id
        WHERE DATE(audit_logs.created_at) = CURDATE()
        AND audit_logs.action != 'GET'
    `).Scan(&count).Error
    if err != nil {
        return 0, err
    }

    s.redis.Set(ctx, cacheKey, count, 5*time.Minute)
    return count, nil
}
```

### Execution Statistics SQL

```go
// GetExecutionStats returns today's execution count and success rate
func (s *DashboardService) GetExecutionStats(ctx context.Context) (*ExecutionStats, error) {
    cacheKey := "dashboard:exec_stats"
    if data, err := s.redis.Get(ctx, cacheKey).Bytes(); err == nil {
        var stats ExecutionStats
        json.Unmarshal(data, &stats)
        return &stats, nil
    }

    today := time.Now().Format("2006-01-02")
    var total, successes int64

    // Total executions today (excluding pending)
    s.db.Model(&models.Execution{}).
        Where("DATE(created_at) = ? AND status != 'pending'", today).
        Count(&total)

    // Successful executions today
    s.db.Model(&models.Execution{}).
        Where("DATE(created_at) = ? AND status IN ('success', 'failed', 'partial', 'cancelled')", today).
        Count(&successes)

    var rate float64
    if successes > 0 || total > 0 {
        rate = float64(successes) / float64(total) * 100
    }

    stats := &ExecutionStats{Total: int(total), SuccessRate: rate}
    data, _ := json.Marshal(stats)
    s.redis.Set(ctx, cacheKey, data, 60*time.Second)
    return stats, nil
}
```

### Frontend TanStack Query Integration

```typescript
// frontend/src/api/dashboard.ts
import apiClient from './client';

export const dashboardApi = {
  getOnlineUsers: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/online-users');
    return response.data.data;
  },
  getActiveRoles: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/active-roles');
    return response.data.data;
  },
  getMonitoringNodes: async (): Promise<number> => {
    const response = await apiClient.get('/dashboard/monitoring-nodes');
    return response.data.data;
  },
  getExecutionStats: async (): Promise<{ total: number; successRate: number }> => {
    const response = await apiClient.get('/dashboard/execution-stats');
    return response.data.data;
  },
};
```

```typescript
// In DashboardPage.tsx — per-card independent query
const { data: onlineUsers, isLoading } = useQuery({
  queryKey: ['dashboard', 'online-users'],
  queryFn: dashboardApi.getOnlineUsers,
  refetchInterval: 60000,
  staleTime: 30000,
});
```

### Backend Route Registration

```go
// routes/router.go — add OnlineTracker to middleware chain (after Auth)
r.Use(middleware.OnlineTracker(rdb))

// Also register dashboard routes
RegisterDashboardRoutes(v1, jwtMiddleware, db, rdb)
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hardcoded `value={0}` on all 4 cards | Real data from `/api/dashboard/*` endpoints | Phase 28 | Cards now reflect actual system state |
| No online user tracking | Redis Sorted Set with 10-min window | Phase 28 | Accurate online user count |
| No dashboard caching | Per-metric Redis caching with independent TTLs | Phase 28 | Reduced DB/Prometheus load |

**Deprecated/outdated:**
- None relevant to this phase.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `PrometheusClient.GetInstances()` is suitable for DASH-04 monitoring nodes count | Architecture Patterns | If the Prometheus query `up{job=~"node-exporter.*"}` returns unexpected results (e.g., non-node targets), the metric will be wrong. Verify by checking existing usage in Phase 27/28 monitoring routes. |
| A2 | Redis client (`redis.NewClient`) is already initialized and available when registering dashboard routes | Environment Availability | If Redis is unavailable, `rdb` is nil. Dashboard endpoints must handle nil Redis gracefully (return 0 or error). The existing pattern in `router.go` lines 156-177 shows Redis initialization only when `cfg.Redis.Host != ""`. |

**If this table is non-empty:** Flag these for user confirmation before implementation.

## Open Questions

1. **Prometheus target scope for DASH-04**
   - What we know: `GetInstances()` queries `up{job=~"node-exporter.*"}` — returns node-exporter targets only
   - What's unclear: Should DASH-04 count ALL Prometheus targets (including Prometheus itself, alertmanager, etc.) or only node-exporter?
   - Recommendation: Use existing `GetInstances()` behavior (node-exporter only) as it's the most useful metric for "monitoring nodes". If scope needs to change, it can be adjusted in `DashboardService.GetMonitoringNodes()`.

2. **Redis unavailability handling**
   - What we know: Redis initialization in `router.go` is conditional (`if cfg.Redis.Host != ""`)
   - What's unclear: Should dashboard endpoints return 0/empty data or 503 when Redis is unavailable?
   - Recommendation: Return 0 for counts with a warning in logs — dashboard should gracefully degrade, not block the entire page.

3. **Goroutine cleanup for expired users**
   - What we know: D-02 specifies `ZREMRANGEBYSCORE users:online 0 <now-600>` to clean up stale entries
   - What's unclear: Should cleanup run on every request (lazy) or via a background goroutine with a ticker?
   - Recommendation: Lazy cleanup on each `GetOnlineUsers()` call — simpler, sufficient for < 200 users. Background ticker adds complexity without benefit at this scale.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Redis | OnlineTracker middleware + dashboard caching | Verified in router.go | go-redis/v9 | Return 0 for metrics, no tracking |
| MySQL | Active roles SQL, execution stats SQL | Verified in router.go | MySQL 8.0 | Return 0 for metrics |
| Prometheus | Monitoring nodes count | Via PrometheusClient | N/A | Return 0, log warning |
| go-redis/v9 | Redis Sorted Set, Get/Set operations | Already in project | v9.x | Return 0 for metrics |

**Missing dependencies with no fallback:**
- None — all dependencies already in project.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None — use test database fixtures |
| Quick run command | `go test ./services/... -run Dashboard -v` |
| Full suite command | `go test ./... -count=1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DASH-01 | Online user count is returned correctly | unit | `go test ./services/... -run TestGetOnlineUsers -x` | NO — new file |
| DASH-02 | OnlineTracker middleware updates ZADD | unit | `go test ./middleware/... -run TestOnlineTracker -x` | NO — new file |
| DASH-03 | Active roles returns distinct role count | unit | `go test ./services/... -run TestGetActiveRoles -x` | NO — new file |
| DASH-04 | Monitoring nodes count from Prometheus | integration | `go test ./services/... -run TestGetMonitoringNodes -x` | NO — new file |
| DASH-05 | Execution stats returns count + success rate | unit | `go test ./services/... -run TestGetExecutionStats -x` | NO — new file |
| DASH-06 | Cache TTL is set correctly per metric | unit | `go test ./services/... -run TestDashboardCacheTTL -x` | NO — new file |

### Sampling Rate
- **Per task commit:** Unit test for that specific service/middleware
- **Per wave merge:** Full suite `go test ./... -count=1`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `services/dashboard_svc_test.go` — unit tests for DashboardService
- [ ] `middleware/online_tracker_test.go` — unit tests for OnlineTracker
- [ ] Framework install: already satisfied (Go testing + existing test infra)

*(If no gaps: "None — existing test infrastructure covers all phase requirements")*

## Security Domain

> Security enforcement is enabled (absent = enabled). Phase 28 involves data display only (read operations), no authentication changes.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No auth changes in this phase |
| V3 Session Management | No | No session changes |
| V4 Access Control | No | Dashboard data is visible to all authenticated users |
| V5 Input Validation | No | All inputs are internal (no user-provided data) |
| V6 Cryptography | No | No cryptographic operations |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| None | — | Phase is read-only dashboard data display |

**No new attack surface introduced.** All endpoints require JWT authentication (inherited from `jwtMW.MiddlewareFunc()` on the `/api/dashboard/*` route group).

## Sources

### Primary (HIGH confidence)
- CONTEXT.md decisions D-01 through D-10 — locked implementation decisions
- UI-SPEC.md Data Refresh Contract — frontend polling contract
- `middleware/audit.go` — async goroutine pattern for middleware defers
- `services/pubsub_service.go` — go-redis/v9 usage patterns
- `pkg/monitoring/prometheus.go` — `GetInstances()` implementation
- `models/execution.go` — `ExecutionStatus` constants (pending/running/success/failed/partial/cancelled)

### Secondary (MEDIUM confidence)
- `routes/router.go` lines 156-177 — Redis initialization pattern, shows conditional Redis availability
- `frontend/src/api/operations.ts` — frontend API client pattern with TypeScript types

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in project, no new dependencies
- Architecture: HIGH — decisions fully locked in CONTEXT.md, pattern consistent with existing audit.go
- Pitfalls: HIGH — based on actual code patterns found in project

**Research date:** 2026-05-11
**Valid until:** 2026-06-11 (30 days — technology stack is stable)
