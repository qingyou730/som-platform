---
phase: 07-data-models-kubeconfig-foundation
plan: 05
subsystem: security
tags: [casbin, rbac, k8s, cluster, authorization]

# Dependency graph
requires:
  - phase: 07-data-models-kubeconfig-foundation
    provides: K8sCluster model, ClusterRegistry, CasbinService already available
provides:
  - ClusterUser model for cluster-level RBAC
  - ListClustersWithAuth with permission filtering
affects:
  - Phase 07 subsequent plans (cluster UI, workload management)

# Tech tracking
tech-stack:
  added: [ClusterUser model, ListClustersWithAuth method]
  patterns: [Casbin RBAC for cluster-level authorization, JOIN filtering for permission checks]

key-files:
  created: []
  modified:
    - models/k8s_cluster.go (ClusterUser model added)
    - models/init.go (ClusterUser AutoMigrate added)
    - services/cluster_service.go (ListClustersWithAuth added, CasbinService dependency)
    - controllers/k8s_controller.go (ListClusters uses userID for filtering)
    - routes/router.go (CasbinService passed to ClusterService)

key-decisions:
  - "Admin users see all clusters via Casbin Enforce check on role"
  - "Non-admin users only see clusters they have ClusterUser entry for"
  - "ClusterUser uses composite unique index on (UserID, ClusterID)"

patterns-established:
  - "Casbin-based admin check before permission filtering"
  - "JOIN query pattern for cluster_users filtering"

requirements-completed: [SEC-02]

# Metrics
duration: 5min
completed: 2026-04-27
---

# Phase 07 Plan 05: Casbin RBAC Cluster Visibility Summary

**ClusterUser model with ListClustersWithAuth filtering - admin users see all clusters, non-admin users see only granted clusters via ClusterUser mapping**

## Performance

- **Duration:** 5 min
- **Started:** 2026-04-27T11:22:42Z
- **Completed:** 2026-04-27T11:27:XXZ
- **Tasks:** 4
- **Files modified:** 5

## Accomplishments
- ClusterUser model with UserID, ClusterID, Role (viewer/operator/admin) fields
- ListClustersWithAuth filters clusters by user permissions via Casbin
- Admin users (Casbin Enforce returns true) see all clusters
- Non-admin users only see clusters from their ClusterUser entries

## Task Commits

Each task was committed atomically:

1. **Task 1: Add ClusterUser model and update AutoMigrate** - `12aa93c` (feat)
2. **Task 2: Update ClusterService.ListClusters to filter by user permissions** - `d02a8ad` (feat)
3. **Task 3: Update K8sController.ListClusters to pass userID** - `efc7312` (feat)
4. **Task 4: Update router to pass CasbinService to ClusterService** - `066b32f` (feat)

## Files Created/Modified
- `models/k8s_cluster.go` - ClusterRole type, ClusterUser struct with composite unique index
- `models/init.go` - ClusterUser added to AutoMigrate list
- `services/cluster_service.go` - casbinSvc field, ListClustersWithAuth method
- `controllers/k8s_controller.go` - ListClusters extracts userID from JWT context
- `routes/router.go` - casbinSvc passed to NewClusterService

## Decisions Made
- Used user.Role.Name from User/Role models to check admin via Casbin Enforce
- ClusterUser composite unique index prevents duplicate user-cluster mappings
- JOIN query pattern to filter clusters by ClusterUser entries

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## Next Phase Readiness
- ClusterUser model ready for Phase 07 subsequent plans
- ListClustersWithAuth available for frontend ClusterSelector component
- No blockers for next plan execution

---
*Phase: 07-data-models-kubeconfig-foundation plan 05*
*Completed: 2026-04-27*
