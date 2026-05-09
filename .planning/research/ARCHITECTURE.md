# Architecture Research: v2.1 K8s Detail Pages + Alert Rules + Execution History + Dashboard

**Domain:** Kubernetes Operations Platform + Monitoring + Automation
**Project:** SOM-Platform v2.1
**Researched:** 2026-05-09
**Confidence:** HIGH

## Executive Summary

v2.1 adds four distinct feature groups to the existing SOM-Platform: K8s resource detail pages with actions, Prometheus alert rule CRUD, execution history enhancement, and real-time dashboard statistics. Each feature integrates cleanly with the existing Gin MVC backend and React SPA frontend following established patterns.

**Key findings:**
- K8s write actions (scale/restart/delete) extend the existing WorkloadService with new methods
- Alert rules require a new model/service/controller following the PrometheusConfigService pattern
- Dashboard stats need a new service with Redis for online presence tracking
- All frontend features use TanStack Query hooks following existing patterns

---

## System Overview

### Current Architecture (v1.5)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Frontend (React SPA)                               │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐                   │
│  │Dashboard │  │  K8s    │  │Monitoring│  │Operations│                   │
│  │  Page    │  │  List   │  │  Page    │  │  Pages   │                   │
│  │(static)  │  │  Pages  │  │          │  │          │                   │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘                   │
│       │             │             │             │                            │
│  ┌────┴─────────────┴─────────────┴─────────────┴────┐                     │
│  │              TanStack Query + React Router v7     │                     │
│  └────────────────────────┬──────────────────────────┘                     │
└───────────────────────────┼────────────────────────────────────────────────┘
                            │ HTTP/REST
┌───────────────────────────┼────────────────────────────────────────────────┐
│                           ▼                                                │
│  ┌────────────────────────────────────────────────────────────────────┐    │
│  │                      Backend (Go Gin MVC)                           │    │
│  ├────────────────────────────────────────────────────────────────────┤    │
│  │  Routes: /k8s/*  /monitoring/*  /executions/*  /users/*           │    │
│  │  Controllers: WorkloadCtrl  ExecCtrl  AlertCtrl  UserCtrl          │    │
│  │  Services: WorkloadService  ExecutionService  AuthService          │    │
│  │  Models: Execution  User  K8sCluster  Script  Credential           │    │
│  └────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

### v2.1 Architecture Extension

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Frontend (v2.1 Extensions)                        │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌─────────────┐  │
│  │   Dashboard  │  │K8s Detail Pgs │  │ Alert Rules  │  │ Exec History│  │
│  │  (enhanced)  │  │(+ actions)    │  │    Page      │  │(enhancement)│  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬──────┘  │
│         │                  │                  │                  │          │
│  ┌──────┴──────────────────┴──────────────────┴──────────────────┴────┐    │
│  │  NEW: useDashboardStats  │ k8sApi (actions) │ useAlertRules       │    │
│  └───────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Backend (v2.1 Extensions)                          │
├─────────────────────────────────────────────────────────────────────────────┤
│  Routes (NEW)                                                              │
│  ├── /dashboard/stats  → DashboardController.GetStats                       │
│  ├── /monitoring/rules → AlertRuleController (CRUD)                        │
│  └── /k8s/.../scale|restart|delete (NEW action routes)                   │
│                                                                             │
│  Controllers (NEW)                                                         │
│  ├── DashboardController (NEW)                                             │
│  └── AlertRuleController (NEW)                                             │
│  Controllers (MODIFIED)                                                    │
│  └── WorkloadController (NEW action handlers)                              │
│                                                                             │
│  Services (NEW)                                                            │
│  ├── DashboardService (NEW) - stats aggregation + Redis presence            │
│  └── AlertRuleService (NEW) - Prometheus rule CRUD                        │
│  Services (MODIFIED)                                                       │
│  └── WorkloadService (NEW: ScaleDeployment, RestartDeployment, etc.)        │
│                                                                             │
│  Models (NEW)                                                              │
│  └── AlertRule (NEW)                                                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Component Responsibilities

| Component | Layer | Responsibility | New/Modified |
|-----------|-------|-----------------|--------------|
| `WorkloadService` | Backend | K8s read + write operations | **MODIFIED** |
| `AlertRuleService` | Backend | Alert rule CRUD, Prometheus API proxy | **NEW** |
| `DashboardService` | Backend | Stats aggregation, online presence | **NEW** |
| `WorkloadController` | Backend | K8s action HTTP handlers | **MODIFIED** |
| `AlertRuleController` | Backend | Alert rule HTTP handlers | **NEW** |
| `DashboardController` | Backend | Stats HTTP handlers | **NEW** |
| `AlertRule` | Backend | Alert rule DB model | **NEW** |
| `DashboardPage` | Frontend | Real-time stats display | **MODIFIED** |
| `ServiceDetailPage` | Frontend | Service detail + actions | **NEW** |
| `AlertRulesPage` | Frontend | Alert rule CRUD UI | **NEW** |
| `ExecutionsPage` | Frontend | Enhanced with filters | **MODIFIED** |

---

## Recommended Project Structure

```
backend/
├── services/
│   ├── workload_service.go       # MODIFIED: add ScaleDeployment, Restart, Delete
│   ├── alert_rule_service.go    # NEW: alert rule CRUD
│   └── dashboard_service.go     # NEW: stats + presence
├── routes/
│   ├── workload_routes.go       # MODIFIED: add action routes
│   ├── alert_rule_routes.go     # NEW: /monitoring/rules CRUD
│   └── dashboard_routes.go      # NEW: /dashboard/stats
├── controllers/
│   ├── workload_controller.go   # MODIFIED: action handlers
│   ├── alert_rule_controller.go # NEW
│   └── dashboard_controller.go  # NEW
└── models/
    ├── alert_rule.go            # NEW: AlertRule model
    └── ...

frontend/src/
├── pages/
│   ├── Dashboard/
│   │   └── DashboardPage.tsx   # MODIFIED: real data from API
│   ├── Kubernetes/
│   │   ├── ServiceDetailPage.tsx    # NEW
│   │   └── DeploymentDetailPage.tsx # MODIFIED: action buttons
│   └── Monitoring/
│       └── AlertRulesPage.tsx       # NEW
├── hooks/
│   ├── useDashboardStats.ts     # NEW
│   └── useAlertRules.ts         # NEW
└── api/
    ├── kubernetes.ts            # MODIFIED: action APIs
    ├── dashboard.ts             # NEW
    └── alertRules.ts           # NEW
```

### Structure Rationale

- **services/**: Business logic - WorkloadService pattern proven, extending for actions
- **routes/**: Follows existing `/api/v1/` group pattern with service instantiation inline
- **controllers/**: Thin HTTP wrappers - AlertRuleController follows PrometheusConfigController pattern
- **pages/**: Feature-based page organization matching existing structure
- **hooks/**: TanStack Query hooks for data fetching - consistent with `useExecutions.ts` pattern

---

## Data Flow

### K8s Action Flow (Scale Deployment)

```
[User clicks "Scale" button]
    │
    ▼
[TanStack Query mutation.useScaleDeployment]
    │
    ├─ Optimistic update: set replicas = new value
    │
    ▼
[API: PATCH /api/v1/k8s/clusters/:id/namespaces/:ns/deployments/:name/scale]
    │
    ▼
[Gin Router] → WorkloadController.ScaleDeployment
    │
    ▼
[WorkloadService.ScaleDeployment]
    │
    ├─ Get clientset from ClusterRegistry
    ├─ Call client-go AppsV1().Deployments().UpdateScale()
    └─ Return updated deployment
    │
    ▼
[Response 200: {replicas: 5}]
    │
    ├─ On success: invalidate deployment query → refetch
    └─ On error: rollback optimistic update, show error message
```

### Dashboard Stats Flow

```
[DashboardPage mount]
    │
    ▼
[useDashboardStats hook]
    │
    ├─ Query: GET /api/v1/dashboard/stats
    ├─ staleTime: 0 (always fetch fresh)
    └─ refetchInterval: 60000 (1 minute)
    │
    ▼
[DashboardService.GetStats]
    │
    ├─ Count online users (Redis SINTER with TTL keys)
    ├─ Count active roles (distinct roles with recent activity)
    ├─ Count executions today (MySQL COUNT with date filter)
    └─ Return DashboardStats{onlineUsers, activeRoles, executionsToday}
    │
    ▼
[Response {onlineUsers: 12, activeRoles: 5, executionsToday: 23}]
    │
    ▼
[TanStack Query cache update] → [DashboardPage re-render]
```

### Alert Rule CRUD Flow

```
[User submits "Create Alert Rule" form]
    │
    ▼
[AlertRulesPage: mutation.createAlertRule]
    │
    ▼
[API: POST /api/v1/monitoring/rules]
    │
    ▼
[AlertRuleController.Create]
    │
    ├─ Parse CreateAlertRuleRequest
    ├─ Validate expression (Prometheus syntax)
    └─ Call AlertRuleService.Create
    │
    ▼
[AlertRuleService.Create]
    │
    ├─ Save to MySQL (AlertRule model)
    ├─ If enabled: POST to Prometheus /api/v1/rules
    └─ Return created AlertRule
    │
    ▼
[Response 201: AlertRule]
    │
    ├─ Invalidate alert rules list query
    └─ Navigate to rules list
```

---

## Architectural Patterns

### Pattern 1: Service Layer Extension

**What:** Existing read-only service extended with write operations
**When:** Adding K8s actions (scale/restart/delete) to WorkloadService
**Trade-offs:** Maintains consistency but service grows large

```go
// services/workload_service.go - NEW methods

// ScaleDeployment scales a deployment to the specified replicas
func (s *WorkloadService) ScaleDeployment(ctx context.Context, clusterID uint, namespace, name string, replicas int32) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }

    scale := &autoscalingv1.Scale{
        Spec: autoscalingv1.ScaleSpec{
            Replicas: replicas,
        },
    }
    _, err = client.AppsV1().Deployments(namespace).UpdateScale(ctx, name, scale)
    return err
}

// RestartDeployment triggers a rollout restart by patching the deployment
func (s *WorkloadService) RestartDeployment(ctx context.Context, clusterID uint, namespace, name string) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }

    // Trigger restart by adding annotation with current timestamp
    patch := fmt.Sprintf(
        `{"spec":{"template":{"metadata":{"annotations":{"restartedAt":"%s"}}}}}`,
        time.Now().Format(time.RFC3339),
    )
    _, err = client.AppsV1().Deployments(namespace).Patch(ctx, name, types.StrategicMergePatchType, []byte(patch))
    return err
}

// DeleteDeployment deletes a deployment
func (s *WorkloadService) DeleteDeployment(ctx context.Context, clusterID uint, namespace, name string) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }
    return client.AppsV1().Deployments(namespace).Delete(ctx, name, metav1.DeleteOptions{})
}
```

### Pattern 2: Feature Hook (TanStack Query)

**What:** Custom hook encapsulating data fetching + caching + polling
**When:** Dashboard stats (60s polling), K8s detail pages
**Trade-offs:** Reusable, consistent with existing hooks

```typescript
// hooks/useDashboardStats.ts
export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: () => dashboardApi.getStats(),
    staleTime: 0,
    refetchInterval: 60000, // 1 minute
  });
}

// hooks/useAlertRules.ts
export function useAlertRules() {
  return useQuery({
    queryKey: ['alertRules'],
    queryFn: () => alertRulesApi.list(),
  });
}

export function useCreateAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAlertRuleRequest) => alertRulesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alertRules'] });
    },
  });
}
```

### Pattern 3: Optimistic UI with Rollback

**What:** Update UI immediately on mutation, rollback on error
**When:** K8s actions (scale/restart/delete) - user expects instant feedback
**Trade-offs:** Better UX, more complex error handling

```typescript
// Example: Scale mutation with optimistic update
const scaleMutation = useMutation({
  mutationFn: ({ name, replicas }: { name: string; replicas: number }) =>
    k8sApi.scaleDeployment(clusterId, namespace, name, replicas),

  onMutate: async ({ name, replicas }) => {
    // Cancel outgoing refetches
    await queryClient.cancelQueries({
      queryKey: ['deployment', clusterId, namespace, name],
    });

    // Snapshot previous value
    const previous = queryClient.getQueryData(['deployment', clusterId, namespace, name]);

    // Optimistically update
    queryClient.setQueryData(['deployment', clusterId, namespace, name], (old: any) => ({
      ...old,
      replicas,
    }));

    return { previous };
  },

  onError: (err, variables, context) => {
    // Rollback on error
    if (context?.previous) {
      queryClient.setQueryData(
        ['deployment', clusterId, namespace, variables.name],
        context.previous
      );
    }
    message.error('扩缩容失败，请重试');
  },

  onSettled: () => {
    // Always refetch after error or success
    queryClient.invalidateQueries({
      queryKey: ['deployment', clusterId, namespace],
    });
  },
});
```

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|-------------------------|
| 0-200 users (current) | Single MySQL + Redis sufficient |
| 200-1000 users | Add Redis connection pooling, dashboard stats can cache 30s |
| 1000+ users | Shard execution history, separate K8s API server |

### Scaling Priorities

1. **First bottleneck:** Dashboard online users (Redis KEYS with TTL) - switch to Redis SET with ZADD for O(1) presence tracking
2. **Second bottleneck:** Execution history with filters - add composite index on (created_at, status)
3. **Third bottleneck:** Alert rules Prometheus sync - add async job queue if many rules

---

## Anti-Patterns

### Anti-Pattern 1: Direct K8s API in Controller

**What:** Putting client-go calls directly in controller handlers
**Why wrong:** Violates MVC separation, makes testing difficult
**Instead:** Keep all K8s operations in WorkloadService

### Anti-Pattern 2: Polling Without Cache Invalidation

**What:** Using refetchInterval without invalidating on mutations
**Why wrong:** Causes race conditions, stale data display
**Instead:** Invalidate queries on mutations, use refetch as fallback

### Anti-Pattern 3: Returning Raw K8s Objects to Frontend

**What:** Returning full `*appsv1.Deployment` directly to frontend
**Why wrong:** Couples frontend to K8s types, exposes unnecessary data
**Instead:** Transform to Response types with explicit fields

### Anti-Pattern 4: Blocking Dashboard Stats on MySQL Count

**What:** Dashboard stats doing SELECT COUNT(*) synchronously
**Why wrong:** Slow for large tables, blocks response
**Instead:** Use Redis counters incremented on activity, async aggregation job

---

## Integration Points

### External Services

| Service | Integration | v2.1 Usage |
|---------|-------------|------------|
| K8s API Server | client-go via ClusterRegistry | Scale/Restart/Delete actions |
| Prometheus | REST API (prometheus/api/v1/rules) | Alert rule sync |
| Redis | go-redis/v9 | Online presence tracking |
| MySQL | GORM | AlertRule storage, execution history |

### Internal Boundaries

| Boundary | Communication | Pattern |
|----------|---------------|---------|
| Frontend → Backend | REST + TanStack Query | Consistent with existing |
| Controller → Service | Direct function call | Follows MVC |
| Service → K8s | client-go via ClusterRegistry | Follows existing |
| Service → Redis | go-redis client | New for dashboard |

---

## v2.1 Feature Integration Details

### Feature 1: K8s Resource Detail Pages + Actions

**Backend Changes:**

| File | Changes |
|------|---------|
| `services/workload_service.go` | Add: ScaleDeployment, RestartDeployment, DeleteDeployment, ScaleStatefulSet, DeleteService, DeletePod |
| `routes/workload_routes.go` | Add: `PATCH /:deployment/scale`, `POST /:deployment/restart`, `DELETE /:deployment` for Deployment/Service/Pod |
| `controllers/workload_controller.go` | Add: ScaleDeployment, RestartDeployment, DeleteDeployment handlers |
| `services/workload_types.go` | Add: DeploymentDetailResponse includes events for actions |

**New Routes:**

```
# Deployment actions
PATCH   /k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment/scale
POST    /k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment/restart
DELETE  /k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment

# Service actions
DELETE  /k8s/clusters/:cluster_id/namespaces/:namespace/services/:service

# Pod actions
DELETE  /k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod
```

**Frontend Changes:**

| File | Changes |
|------|---------|
| `pages/Kubernetes/ServiceDetailPage.tsx` | **NEW** - Service detail with YAML, endpoints, events tabs |
| `pages/Kubernetes/DeploymentDetailPage.tsx` | Add: Scale modal, Restart button, Delete button |
| `pages/Kubernetes/PodDetailPage.tsx` | Add: Delete button |
| `api/kubernetes.ts` | Add: scaleDeployment, restartDeployment, deleteDeployment, deleteService, deletePod |
| `stores/kubernetesStore.ts` | No changes needed |

### Feature 2: Prometheus Alert Rules CRUD

**Backend Changes:**

| File | Changes |
|------|---------|
| `models/alert_rule.go` | **NEW** - AlertRule model (name, expr, duration, severity, labels, enabled) |
| `services/alert_rule_service.go` | **NEW** - List, Get, Create, Update, Delete, SyncToPrometheus |
| `controllers/alert_rule_controller.go` | **NEW** - HTTP handlers |
| `routes/alert_rule_routes.go` | **NEW** - /monitoring/rules CRUD routes |

**AlertRule Model:**

```go
type AlertRule struct {
    ID          uint      `gorm:"primaryKey"`
    Name        string    `gorm:"type:varchar(100);not null"`
    Expr        string    `gorm:"type:text;not null"`        // Prometheus expression
    Duration    int       `gorm:"not null"`                   // seconds
    Severity    string    `gorm:"type:varchar(20);not null"` // critical/warning/info
    Labels      StringArray `gorm:"type:json"`                // label key-values
    Annotations StringArray `gorm:"type:json"`                // annotation key-values
    Enabled     bool      `gorm:"default:true"`
    CreatedBy   uint      `gorm:"not null"`
    CreatedAt   time.Time
    UpdatedAt   time.Time
    DeletedAt   gorm.DeletedAt
}
```

**New Routes:**

```
GET    /api/v1/monitoring/rules          # List all alert rules
GET    /api/v1/monitoring/rules/:id      # Get single rule
POST   /api/v1/monitoring/rules          # Create rule
PUT    /api/v1/monitoring/rules/:id      # Update rule
DELETE /api/v1/monitoring/rules/:id     # Delete rule
POST   /api/v1/monitoring/rules/sync     # Sync all enabled rules to Prometheus
```

**Frontend Changes:**

| File | Changes |
|------|---------|
| `pages/Monitoring/AlertRulesPage.tsx` | **NEW** - Table + Create/Edit modal |
| `hooks/useAlertRules.ts` | **NEW** |
| `api/alertRules.ts` | **NEW** |
| `pages/Monitoring/components/PrometheusConfigPage.tsx` | No changes |

### Feature 3: Execution History Enhancement

**Backend Changes:**

| File | Changes |
|------|---------|
| `services/execution_svc.go` | Modify: ListExecutions with filter params (status, scriptId, dateFrom, dateTo) |
| `controllers/execution_controller.go` | Modify: ListExecutions parse filter query params |

**Filter Parameters:**

```
GET /api/v1/executions?status=running&scriptId=5&dateFrom=2026-05-01&dateTo=2026-05-09
```

**Frontend Changes:**

| File | Changes |
|------|---------|
| `pages/Operations/ExecutionsPage.tsx` | Add: Status dropdown filter, date range picker |
| `hooks/useExecutions.ts` | Modify: accept filter options |
| `api/operations.ts` | Modify: list accepts filter params |

### Feature 4: Dashboard Enhancement

**Backend Changes:**

| File | Changes |
|------|---------|
| `services/dashboard_service.go` | **NEW** - GetStats with online users, active roles, executions today |
| `controllers/dashboard_controller.go` | **NEW** |
| `routes/dashboard_routes.go` | **NEW** - /dashboard/stats route |
| `middleware/auth.go` | Modify: Track online presence in Redis on login |

**Online Presence Tracking:**

```go
// On login (in AuthService or refresh token service)
func TrackOnlineUser(userID uint) error {
    ctx := context.Background()
    key := fmt.Sprintf("online:%d", userID)
    return redis.Set(ctx, key, time.Now().Unix(), 5*time.Minute).Err()
}

// DashboardService.GetStats
func (s *DashboardService) GetStats() (*DashboardStats, error) {
    // Count online users (keys with "online:" prefix)
    ctx := context.Background()
    onlineCount := 0
    iter := redis.Scan(ctx, 0, "online:*", 100).Iterator()
    for iter.Next(ctx) {
        onlineCount++
    }

    // Count active roles (distinct roles with activity in last 24h)
    var activeRoleCount int64
    s.db.Model(&models.User{}).
        Where("updated_at > ?", time.Now().Add(-24*time.Hour)).
        Distinct("role").Count(&activeRoleCount)

    // Count executions today
    var executionsToday int64
    s.db.Model(&models.Execution{}).
        Where("created_at > ?", time.Now().Truncate(24*time.Hour)).
        Count(&executionsToday)

    return &DashboardStats{
        OnlineUsers:     onlineCount,
        ActiveRoles:     int(activeRoleCount),
        ExecutionsToday: int(executionsToday),
    }, nil
}
```

**New Route:**

```
GET /api/v1/dashboard/stats
```

**Frontend Changes:**

| File | Changes |
|------|---------|
| `pages/DashboardPage.tsx` | Replace static values with useDashboardStats data |
| `hooks/useDashboardStats.ts` | **NEW** |
| `api/dashboard.ts` | **NEW** |

---

## Build Order (Dependency-Aware)

```
Phase 1: Dashboard Backend (Foundation)
├── NEW: DashboardService.GetStats
├── NEW: DashboardController
├── NEW: /dashboard/stats route
└── Output: Stats endpoint available

Phase 2: Dashboard Frontend
├── NEW: useDashboardStats hook
├── NEW: dashboard.ts API
├── MODIFY: DashboardPage with real data
└── Depends on: Phase 1

Phase 3: K8s Actions Backend
├── MODIFY: WorkloadService (ScaleDeployment, RestartDeployment, Delete*)
├── MODIFY: WorkloadController (action handlers)
├── NEW: Action routes in workload_routes.go
└── Output: K8s write operations available

Phase 4: K8s Detail Pages Frontend
├── NEW: ServiceDetailPage.tsx
├── MODIFY: DeploymentDetailPage with action buttons
├── MODIFY: PodDetailPage with delete button
├── MODIFY: kubernetes.ts with action APIs
└── Depends on: Phase 3

Phase 5: Alert Rules Backend
├── NEW: AlertRule model
├── NEW: AlertRuleService
├── NEW: AlertRuleController
├── NEW: /monitoring/rules routes
└── Output: Alert rule CRUD available

Phase 6: Alert Rules Frontend
├── NEW: AlertRulesPage.tsx
├── NEW: useAlertRules hook
├── NEW: alertRules.ts API
└── Depends on: Phase 5

Phase 7: Execution History Enhancement
├── MODIFY: ExecutionService.ListExecutions with filters
├── MODIFY: ExecutionsPage with filter UI
├── No backend changes needed for frontend enhancement
└── Independent, can run parallel with Phase 5-6
```

**Critical Path:** Dashboard (1-2) is independent and provides early value. K8s Actions (3-4) is the most complex and should be next. Alert Rules (5-6) can follow. Execution History (7) is smallest change.

**Parallelization:** Phase 5-7 can run in parallel after Phase 3-4 since they don't share code.

---

## Confidence Assessment

| Area | Confidence | Reason |
|------|------------|--------|
| Stack compatibility | HIGH | All v2.1 features extend existing patterns without introducing new tech |
| K8s action integration | HIGH | WorkloadService pattern proven, client-go UpdateScale API stable |
| Alert rule CRUD | HIGH | PrometheusConfigService pattern identical, Prometheus rules API standard |
| Dashboard stats | MEDIUM | Redis presence tracking needs validation under load |
| Frontend patterns | HIGH | TanStack Query hooks + optimistic updates standard |

---

## Sources

- [Project existing codebase](file:///Users/chenjunhan/works/claude-demand/SOM-Platform)
- [TanStack Query mutations](https://tanstack.com/query/latest/docs/framework/react/guides/mutations) - optimistic update pattern
- [K8s Deployment Scale API](https://kubernetes.io/docs/reference/generated/kubernetes-api/v1.28/#scale-autoscaling-v1) - UpdateScale behavior
- [Prometheus Rules API](https://prometheus.io/docs/prometheus/latest/querying/api/#rules) - alert rule CRUD
- [Redis Presence Tracking](https://redis.io/docs/manual patterns/#消耗式登场) - TTL-based presence

---
*Architecture research for: SOM-Platform v2.1 milestone*
*Researched: 2026-05-09*
