# Phase 9: HPA Management - Research

**Researched:** 2026-04-27
**Domain:** Kubernetes Horizontal Pod Autoscaler (HPA) v2 API via client-go
**Confidence:** HIGH (verified against client-go v0.32.0 source)

## Summary

Phase 9 implements HPA management using Kubernetes autoscaling/v2 API via client-go. The implementation follows Phase 8's established patterns: independent service, typed responses, and RESTful routing. Key technical decisions include using `client.AutoscalingV2()` for HPA operations and implementing PATCH for partial updates (minReplicas, maxReplicas, target thresholds).

**Primary recommendation:** Create an independent `HPAService` that reuses `ClusterRegistry.GetClientset()` and implements `ListHPAs`, `GetHPA`, `UpdateHPASpec` (PATCH), and `GetHPAEvents` methods.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Use `autoscaling/v2` API — supports CPU + memory dual metrics, better conditions structure
- **D-02:** Independent HPAService (not merged into WorkloadService) — HPA has write operations while WorkloadService is read-only
- **D-03:** API routes follow Phase 8 path style — `/api/v1/k8s/clusters/:cluster_id/hpas` and `/api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name`
- **D-04:** Use PATCH for partial HPA updates — minReplicas, maxReplicas, target thresholds; Scale subresource via `UpdateScale()` for direct replica override

### Claude's Discretion (not yet decided)
- HPA events (Events) retrieval method — events vs conditions
- HPAListResponse pagination strategy — cursor pagination复用
- HPADetailResponse中ScaleTarget (关联Deployment)解析方式
- HPAService response结构体字段命名

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| HPA-01 | 用户可以查看集群中所有 HPA 资源列表（名称、命名空间、最小/最大副本数、当前副本数、目标 CPU/内存） | `HorizontalPodAutoscalerList` via `client.AutoscalingV2().HorizontalPodAutoscalers(namespace).List()` |
| HPA-02 | 用户可以查看单个 HPA 的详细信息（关联的 Deployment、扩缩容条件、历史事件） | `HorizontalPodAutoscaler` status with conditions + Events API |
| HPA-03 | 用户可以调整 HPA 的最小/最大副本数 | PATCH on HPA spec with `minReplicas`/`maxReplicas` |
| HPA-04 | 用户可以调整 HPA 的目标 CPU/内存阈值 | PATCH on HPA spec with `metrics` containing `ResourceMetricSource` |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `k8s.io/client-go` | v0.32.0 | K8s API client | Project already uses this version |
| `k8s.io/api/autoscaling/v2` | v0.32.0 | HPA v2 types | Decision D-01 locks this API version |
| `k8s.io/apimachinery` | v0.32.0 | Common types (metav1, labels, etc.) | Already in go.mod |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `k8s.io/client-go/scale` | v0.32.0 | Scale subresource client | For direct replica override via Scale subresource |

**Installation:** No new packages required — client-go and api already in go.mod

---

## Architecture Patterns

### Recommended Project Structure
```
services/
├── hpa_service.go       # HPAService with ListHPAs, GetHPA, UpdateHPA, GetHPAEvents
├── hpa_types.go         # HPA response types (mirrors workload_types.go)
├── workload_service.go  # Phase 8 - unchanged
├── workload_types.go    # Phase 8 - unchanged

controllers/
├── hpa_controller.go    # HPAController handlers

routes/
├── hpa_routes.go       # Route registration (mirrors workload_routes.go)
```

### Pattern 1: Independent Service (HPAService)
**What:** Separate service for HPA operations, mirroring WorkloadService structure
**When to use:** HPA requires write operations (updates) while WorkloadService is read-only
**Example:**
```go
// services/hpa_service.go
type HPAService struct {
    registry *ClusterRegistry
}

func NewHPAService(registry *ClusterRegistry) *HPAService {
    return &HPAService{registry: registry}
}

func (s *HPAService) ListHPAs(clusterID uint, namespace string) ([]HPAResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }
    hpas, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).List(ctx, metav1.ListOptions{})
    // transform to HPAResponse
}
```

### Pattern 2: PATCH for Partial Updates
**What:** Use strategic merge patch to update only specific fields
**When to use:** HPA-03 (minReplicas/maxReplicas) and HPA-04 (target thresholds)
**Example:**
```go
// Using client-go Patch
patchData := []byte(`{"spec":{"minReplicas":3,"maxReplicas":10}}`)
client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Patch(ctx, name, types.StrategicMergePatchType, patchData, metav1.PatchOptions{})
```

### Pattern 3: Scale Subresource for Direct Replica Override
**What:** Update replicas bypassing HPA controller
**When to use:** When user wants to manually set desired replicas directly
**Example:**
```go
// Using scale subresource client from k8s.io/client-go/scale
import "k8s.io/client-go/scale"
scaleClient, _ := scale.NewForConfig(restConfig, mapper, resolver, kindResolver)
scale := &autoscalingv1.Scale{
    Spec: autoscalingv1.ScaleSpec{Replicas: 5},
}
scaleClient.Scales(namespace).Update(ctx, schema.GroupResource{Group: "autoscaling", Resource: "horizontalpodautoscalers"}, scale, metav1.UpdateOptions{})
```

### Anti-Patterns to Avoid
- **Don't use autoscaling/v1:** Deprecated, lacks memory metrics and better conditions
- **Don't merge HPA into WorkloadService:** HPA requires write operations, WorkloadService is read-only
- **Don't use UpdateScale for threshold changes:** Use PATCH on HPA spec, not Scale subresource

---

## HPA v2 API Types (k8s.io/api/autoscaling/v2)

### Core Types
```go
// HorizontalPodAutoscaler - main resource
type HorizontalPodAutoscaler struct {
    metav1.TypeMeta
    metav1.ObjectMeta
    Spec   HorizontalPodAutoscalerSpec   // minReplicas, maxReplicas, metrics, scaleTargetRef
    Status HorizontalPodAutoscalerStatus  // currentReplicas, desiredReplicas, conditions
}

// HorizontalPodAutoscalerSpec - what the autoscaler should do
type HorizontalPodAutoscalerSpec struct {
    ScaleTargetRef CrossVersionObjectReference  // Points to target (Deployment)
    MinReplicas    *int32                       // Lower limit (nil = 0 if HPAScaleToZero enabled)
    MaxReplicas    int32                        // Upper limit
    Metrics        []MetricSpec                 // CPU, memory, custom metrics
    Behavior       *HorizontalPodAutoscalerBehavior  // Scaling policies
}

// CrossVersionObjectReference - identifies target
type CrossVersionObjectReference struct {
    Kind       string  // "Deployment" etc
    Name       string
    APIVersion string
}

// HorizontalPodAutoscalerStatus - current state
type HorizontalPodAutoscalerStatus struct {
    ObservedGeneration *int64
    LastScaleTime      *metav1.Time
    CurrentReplicas    int32
    DesiredReplicas    int32
    CurrentMetrics     []MetricStatus
    Conditions         []HorizontalPodAutoscalerCondition
}

// HorizontalPodAutoscalerCondition - scaling state
type HorizontalPodAutoscalerCondition struct {
    Type               HorizontalPodAutoscalerConditionType
    Status             v1.ConditionStatus
    LastTransitionTime metav1.Time
    Reason             string
    Message            string
}

// MetricSpec - what metrics to scale on
type MetricSpec struct {
    Type              MetricSourceType  // "Resource", "Pods", "Object", "External"
    Resource          *ResourceMetricSource  // CPU/memory
   Pods              *PodsMetricSource
    Object            *ObjectMetricSource
    External          *ExternalMetricSource
    ContainerResource *ContainerResourceMetricSource
}

// ResourceMetricSource - for CPU/memory
type ResourceMetricSource struct {
    Name   v1.ResourceName  // "cpu" or "memory"
    Target MetricTarget     // target value
}

// MetricTarget - target value for metric
type MetricTarget struct {
    Type           MetricTargetType  // "Utilization", "AverageValue", "Value"
    Value          *int64
    AverageValue   *int64
    AverageUtilization *int32
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HPA List/Get | Custom REST client | `client.AutoscalingV2().HorizontalPodAutoscalers()` | TypedClient provides type-safe operations |
| Partial updates | PUT full replacement | PATCH with strategic merge | Only update changed fields |
| Scale subresource | Raw HTTP to /scale | `k8s.io/client-go/scale.ScaleInterface` | Proper error handling and retry |
| Metric parsing | Manual JSON decode | Use MetricStatus types directly | Already structured in client-go |

**Key insight:** client-go TypedClient is the standard — don't wrap with dynamic client or raw REST calls.

---

## Runtime State Inventory

> This section is not applicable for Phase 9 — HPA management is purely read/write to Kubernetes API, no rename/refactor/migration operations.

**Verification:** Phase 9 only interacts with live K8s clusters via client-go, does not involve:
- No stored data migrations
- No service configuration changes
- No OS-level registrations
- No secrets/env var changes
- No build artifact modifications

---

## Common Pitfalls

### Pitfall 1: Wrong API Version for Memory Metrics
**What goes wrong:** Memory metric not appearing in HPA list
**Why it happens:** autoscaling/v1 only supports CPU; memory requires v2
**How to avoid:** Use `client.AutoscalingV2()` not `client.AutoscalingV1()`
**Warning signs:** `targetMemoryUtilizationPercentage` being used (v1 style)

### Pitfall 2: Patch Type Mismatch
**What goes wrong:** PATCH fails with "invalid patch" error
**Why it happens:** Using wrong PatchType (JSON vs StrategicMerge)
**How to avoid:** Use `types.StrategicMergePatchType` for HPA spec updates
**Warning signs:** Error: "unable to find api group"

### Pitfall 3: Scale vs Spec Confusion
**What goes wrong:** Trying to update thresholds via Scale subresource
**Why it happens:** Scale subresource only controls replica count, not thresholds
**How to avoid:** PATCH HPA spec for thresholds, Scale subresource only for replicas
**Warning signs:** Updating minReplicas via Scale subresource doesn't persist

### Pitfall 4: Namespace Scope Confusion
**What goes wrong:** Listing HPAs without namespace returns empty
**Why it happens:** HPA is namespace-scoped, must specify namespace
**How to avoid:** For cluster-wide HPA list, iterate all namespaces or use client.CoreV1().Namespaces().List() first
**Warning signs:** List returns zero items unexpectedly

---

## Code Examples

### List HPAs (HPA-01)
```go
// Source: client-go autoscaling/v2
hpas, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).List(ctx, metav1.ListOptions{})
if err != nil {
    return nil, err
}
for _, hpa := range hpas.Items {
    // Access: hpa.Name, hpa.Namespace, hpa.Spec.MinReplicas, hpa.Spec.MaxReplicas
    // Access: hpa.Status.CurrentReplicas, hpa.Status.DesiredReplicas
    // Access metrics: hpa.Spec.Metrics[0].Resource.Target.Value
}
```

### Get HPA Details with Events (HPA-02)
```go
// Get HPA with conditions
hpa, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Get(ctx, name, metav1.GetOptions{})

// Get events for this HPA
eventOpts := &metav1.ListOptions{
    FieldSelector: fmt.Sprintf("involvedObject.name=%s,involvedObject.namespace=%s,involvedObject.kind=HorizontalPodAutoscaler", name, namespace),
}
events, _ := client.CoreV1().Events(namespace).List(ctx, *eventOpts)

// Access scaleTargetRef from spec
scaleTarget := hpa.Spec.ScaleTargetRef // Kind, Name, APIVersion
```

### Update HPA minReplicas/maxReplicas (HPA-03)
```go
// Using Strategic Merge Patch
patchData := map[string]interface{}{
    "spec": map[string]interface{}{
        "minReplicas": int32(2),
        "maxReplicas": int32(10),
    },
}
patchBytes, _ := json.Marshal(patchData)
result, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Patch(ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
```

### Update CPU/Memory Thresholds (HPA-04)
```go
// Update target CPU utilization to 70%
patchData := map[string]interface{}{
    "spec": map[string]interface{}{
        "metrics": []map[string]interface{}{
            {
                "type": "Resource",
                "resource": map[string]interface{}{
                    "name": "cpu",
                    "target": map[string]interface{}{
                        "type": "Utilization",
                        "averageUtilization": int32(70),
                    },
                },
            },
            {
                "type": "Resource",
                "resource": map[string]interface{}{
                    "name": "memory",
                    "target": map[string]interface{}{
                        "type": "Utilization",
                        "averageUtilization": int32(80),
                    },
                },
            },
        },
    },
}
patchBytes, _ := json.Marshal(patchData)
result, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Patch(ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| autoscaling/v1 | autoscaling/v2 | K8s 1.12+ | Memory metrics, better conditions |
| kubectl scale | PATCH on HPA spec | K8s 1.7+ | Preserve other HPA settings |
| Custom metric APIs | MetricStatus + CurrentMetrics | K8s 1.12+ | Standard metric reporting |
| ReplicationController | HPA on Deployment | K8s 1.2+ | Better integration with labels |

**Deprecated/outdated:**
- `targetCPUUtilizationPercentage` (v1 style) — use `metrics[].resource.target.averageUtilization`
- autoscaling/v1 API — v2 supports memory metrics

---

## Open Questions

1. **Should HPAService use cursor pagination like WorkloadService?**
   - What we know: Phase 8 uses cursor pagination (limit/continue token)
   - What's unclear: HPAs typically fewer than Pods — may not need pagination
   - Recommendation: Start without pagination, add if needed (YAGNI)

2. **How to retrieve HPA events vs conditions?**
   - What we know: Conditions are in `hpa.Status.Conditions`, Events from CoreV1
   - What's unclear: Which events to show (scaling events only vs all)
   - Recommendation: Show conditions as primary, events as supplementary

3. **Scale subresource vs PATCH for HPA-03?**
   - What we know: D-04 mentions UpdateScale for Scale subresource
   - What's unclear: When to use Scale subresource vs PATCH
   - Recommendation: PATCH for minReplicas/maxReplicas spec changes; Scale subresource only if explicitly overriding HPA controller

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies beyond existing project infrastructure)

**Verification:**
- Go 1.25.0 — available (`go version`)
- client-go v0.32.0 — in go.mod
- Kubernetes cluster — accessed via kubeconfig from ClusterRegistry
- No additional tools required

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None — unit tests only |
| Quick run command | `go test ./services/... -run TestHPA -v` |
| Full suite command | `go test ./... -count=1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| HPA-01 | List HPAs with spec/status | unit | `go test ./services/hpa_service_test.go -run TestListHPAs` | No - Wave 0 |
| HPA-02 | Get HPA details with events | unit | `go test ./services/hpa_service_test.go -run TestGetHPA` | No - Wave 0 |
| HPA-03 | Update minReplicas/maxReplicas | unit | `go test ./services/hpa_service_test.go -run TestUpdateHPAReplicas` | No - Wave 0 |
| HPA-04 | Update CPU/memory thresholds | unit | `go test ./services/hpa_service_test.go -run TestUpdateHPAThresholds` | No - Wave 0 |

### Sampling Rate
- **Per task commit:** Unit test for changed service method
- **Per wave merge:** `go test ./services/hpa_service_test.go`
- **Phase gate:** All HPA tests green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `services/hpa_service_test.go` — unit tests for HPAService
- [ ] `services/hpa_types_test.go` — type response tests (if needed)
- Framework install: None — using Go standard testing

---

## Sources

### Primary (HIGH confidence)
- `k8s.io/client-go@v0.32.0/kubernetes/typed/autoscaling/v2/horizontalpodautoscaler.go` — HorizontalPodAutoscalerInterface verified
- `k8s.io/api/autoscaling/v2` — HPA v2 types verified via `go doc`
- `k8s.io/client-go@v0.32.0/scale/interfaces.go` — ScaleInterface for subresource updates

### Secondary (MEDIUM confidence)
- Kubernetes HPA documentation — official API conventions
- Phase 8 WorkloadService patterns — verified against existing code

### Tertiary (LOW confidence)
None — all findings verified against client-go source

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — client-go version matches project
- Architecture: HIGH — follows Phase 8 established patterns
- Pitfalls: HIGH — verified against client-go API surface

**Research date:** 2026-04-27
**Valid until:** 2026-05-27 (30 days — client-go API stable)
