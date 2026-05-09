# Phase 25 Plan 02: Service Migration - External Client Wrappers Summary

## Plan Metadata

| Field | Value |
|-------|-------|
| Phase | 25 |
| Plan | 02 |
| Type | execute |
| Wave | 2 |
| Status | COMPLETED |
| Autonomous | true |
| Started | 2026-05-09T00:00:00Z |
| Duration | ~15 minutes |

## Objective

Update service layer method signatures to accept context.Context parameter, update controllers to pass request context, and remove all context.Background() + 30s hardcoded timeout anti-patterns. Also update PrometheusClient to support context injection into HTTP requests.

## Tasks Completed

### Task 1: Update WorkloadService method signatures to accept ctx parameter
**Status:** COMPLETED
**Files Modified:** `services/workload_service.go`

**Methods Updated:**
- `GetClusterOverview(ctx context.Context, clusterID uint)`
- `ListNodes(ctx context.Context, clusterID uint)`
- `ListNamespaces(ctx context.Context, clusterID uint)`
- `ListPods(ctx context.Context, clusterID uint, namespace string, ...)`
- `GetPod(ctx context.Context, clusterID uint, namespace, podName string)`
- `ListDeployments(ctx context.Context, clusterID uint, namespace, ...)`
- `GetDeployment(ctx context.Context, clusterID uint, namespace, name string)`
- `ListServices(ctx context.Context, clusterID uint, namespace, ...)`
- `GetService(ctx context.Context, clusterID uint, namespace, name string)`
- `ListConfigMaps(ctx context.Context, clusterID uint, namespace, ...)`
- `ListSecrets(ctx context.Context, clusterID uint, namespace, ...)`

**Changes Made:**
- Added `ctx context.Context` as first parameter to all methods
- Removed `ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)` and `defer cancel()`
- Changed `fmt.Errorf` to `apperrors.NormalizeK8sError(err, "")`
- Updated import to use `apperrors "som-platform/pkg/errors"` alias
- `StreamPodLogs` updated to use `c.Request.Context()` instead of `context.Background()`

### Task 2: Update HPAService method signatures to accept ctx parameter
**Status:** COMPLETED
**Files Modified:** `services/hpa_service.go`

**Methods Updated:**
- `ListHPAs(ctx context.Context, clusterID uint, namespace string, limit int, continueToken string)`
- `GetHPA(ctx context.Context, clusterID uint, namespace, name string)`
- `UpdateHPASpec(ctx context.Context, clusterID uint, namespace, name string, req *UpdateHPASpecRequest)`

**Changes Made:**
- Added `ctx context.Context` as first parameter to all methods
- Removed `ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)` and `defer cancel()`
- Changed error returns to use `apperrors.NormalizeK8sError(err, "")`
- Added import for `apperrors "som-platform/pkg/errors"`

### Task 3: Update PrometheusClient to support context in HTTP requests
**Status:** COMPLETED
**Files Modified:** `pkg/monitoring/prometheus.go`

**Methods Updated:**
- `QueryInstant(ctx context.Context, query string)`
- `QueryRange(ctx context.Context, query, start, end, step string)`
- `GetMetricSummary(ctx context.Context, instance string)`
- `GetInstances(ctx context.Context)`
- `queryScalar(ctx context.Context, query string)`

**Changes Made:**
- Changed `c.client.Get(url)` to `http.NewRequestWithContext(ctx, "GET", urlStr, nil)` + `c.client.Do(req)`
- Context propagated from `GetMetricSummary` to internal `queryScalar` calls
- `GetInstances` now passes context to `QueryInstant`

### Task 4: Update controllers to pass gin.Context.Request.Context() to service methods
**Status:** COMPLETED
**Files Modified:** `controllers/workload_controller.go`, `controllers/hpa_controller.go`, `controllers/monitoring_controller.go`

**Changes Made:**
- All WorkloadService method calls now pass `ctx.Request.Context()` as first argument
- All HPAService method calls now pass `ctx.Request.Context()` as first argument
- All PrometheusClient method calls now pass `ctx.Request.Context()` as first argument
- Test file `services/hpa_service_test.go` updated to pass `context.Background()` to service methods

## Verification

### Build Status
```
go build ./...  # PASSED
go vet ./...   # PASSED
```

### Anti-pattern Removal Verification
- **context.Background() in service methods:** NONE remaining in workload_service.go and hpa_service.go (only in test files and non-K8s client code like Redis, WebSocket)
- **30s hardcoded timeout:** NONE remaining in K8s client calls

## Deviations from Plan

None - plan executed exactly as written.

## Threat Model Compliance

| Threat ID | Category | Status |
|-----------|----------|--------|
| T-25-03 | DoS - ctx deadline propagation | MITIGATED - Request context deadline now crosses Controller -> Service -> External Client boundaries |
| T-25-04 | Information Disclosure - context values | ACCEPT - Request context may carry user info, already trusted at controller layer |

## Key Files Modified

| File | Changes |
|------|---------|
| `services/workload_service.go` | 11 methods updated, removed 11 context.Background() + 30s timeout patterns |
| `services/hpa_service.go` | 3 methods updated, removed 3 context.Background() + 30s timeout patterns |
| `pkg/monitoring/prometheus.go` | 5 methods updated, context now injected into HTTP requests |
| `controllers/workload_controller.go` | 11 service calls updated to pass ctx.Request.Context() |
| `controllers/hpa_controller.go` | 3 service calls updated to pass ctx.Request.Context() |
| `controllers/monitoring_controller.go` | 3 PrometheusClient calls updated to pass ctx.Request.Context() |
| `services/hpa_service_test.go` | Test calls updated to pass context.Background() |

## Requirements Met

- [x] ERR-ISOLATION-03: Request context deadline propagation across trust boundaries

## Success Criteria Status

| Criteria | Status |
|----------|--------|
| All WorkloadService methods accept ctx as first parameter | PASSED |
| All HPAService methods accept ctx as first parameter | PASSED |
| All controllers pass c.Request.Context() to service methods | PASSED |
| No context.Background() + 30s hardcoded timeout in service layer | PASSED |
| PrometheusClient methods accept context and use req.WithContext(ctx) | PASSED |
| Entire project compiles without errors | PASSED |
