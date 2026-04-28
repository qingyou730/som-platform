# Phase 8: Workload Service Layer - Research

**Researched:** 2026-04-27
**Domain:** Kubernetes workload management via client-go Typed Client
**Confidence:** HIGH

## Summary

Phase 8 delivers a unified WorkloadService that provides read-only access to Kubernetes resources (Pods, Deployments, Services, ConfigMaps/Secrets) and cluster overview statistics. The service leverages the existing `ClusterRegistry.GetClientset(clusterID)` pattern from Phase 7 to obtain authenticated Clientsets. Container log streaming uses SSE (Server-Sent Events) for one-way push, aligned with the project's existing SSE infrastructure. Cursor-based pagination and dual selector support (Field/Label) fulfill WORKLOAD-07 filtering requirements.

**Primary recommendation:** Build a single `WorkloadService` that wraps client-go Typed Clients, with SSE-based log streaming routed through the existing SSEService infrastructure.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Unified WorkloadService handles all K8s resource operations (read-only, methods per resource type)
- **D-02:** Path parameter API style — `/api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods`
- **D-03:** SSE for container log streaming (not WebSocket) — HTTP compatible, single-direction
- **D-04:** Cursor pagination with `?limit=20&continue=token`
- **D-05:** Both Field Selector (`fieldSelector`) and Label Selector (`labelSelector`) supported

### Claude's Discretion
- Namespace list API path design
- Pod Events aggregation approach
- Secret base64 decoding handling
- Node CPU/memory data format transformation
- Response struct design per resource type

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| OVERVIEW-01 | Cluster basic info (API version, node count, namespace count) | `client.Discovery().ServerVersion()`, `client.CoreV1().Nodes().List()` |
| OVERVIEW-02 | Node overview (name, status, role, CPU/memory) | `client.CoreV1().Nodes().List()` with `metav1.ListOptions` |
| OVERVIEW-03 | Cluster resource stats (Total Pods, Running/Failed/Pending) | `client.CoreV1().Pods().List()` aggregate status counts |
| WORKLOAD-01 | Pod list by namespace (name, status, restarts, age) | `client.CoreV1().Pods(namespace).List()` |
| WORKLOAD-02 | Pod detail (containers, resources, events, labels/annotations) | `client.CoreV1().Pods(namespace).Get(name)`, `client.CoreV1().Events(namespace).List()` |
| WORKLOAD-03 | Deployment list (name, namespace, replicas, available, status) | `client.AppsV1().Deployments(namespace).List()` |
| WORKLOAD-04 | Deployment detail (Pod template, replica policy, update strategy) | `client.AppsV1().Deployments(namespace).Get(name)` |
| WORKLOAD-05 | Service list (name, type, ClusterIP, ports, pod selector) | `client.CoreV1().Services(namespace).List()` |
| WORKLOAD-06 | ConfigMap/Secret list (name, namespace, type, keys count) | `client.CoreV1().ConfigMaps(namespace).List()`, `client.CoreV1().Secrets(namespace).List()` |
| WORKLOAD-07 | Filter/search workloads (name, labels, namespace) | Field selector + Label selector via `metav1.ListOptions` |
| LOGS-01 | Pod container logs (multi-container support) | `client.CoreV1().Pods(namespace).GetLogs(name, &opts)` |
| LOGS-02 | Time-range logs (`sinceSeconds` or `sinceTime`) | Log options `SinceSeconds`, `SinceTime` |
| LOGS-03 | Real-time log streaming (continuous stream) | SSE channel write loop with tail=-1 |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| k8s.io/client-go | v0.32.0 | K8s API client | Project already locked; Typed Client for type safety |
| k8s.io/api | v0.32.0 | K8s API types | Auto-generated from openapi release-1.32 |
| k8s.io/apimachinery | v0.32.0 | Common utilities | Required by client-go |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| SSE Service | existing | Log streaming push | `InitSSEService().RegisterClient()` per LOGS-03 |

### No New Dependencies
All required libraries already present in `go.mod`.

**Installation verification:**
```bash
npm view not-applicable # N/A - Go project
# Verify via:
go list -m k8s.io/client-go  # should show v0.32.0
```

## Architecture Patterns

### Recommended Project Structure
```
services/
├── cluster_registry.go     # existing — GetClientset(clusterID)
├── cluster_service.go      # existing — cluster CRUD
├── workload_service.go     # NEW — unified workload operations
└── ...

controllers/
├── k8s_controller.go       # existing — cluster CRUD
├── workload_controller.go  # NEW — workload handlers
└── ...

routes/
├── k8s.go                  # existing — cluster routes
├── workload_routes.go     # NEW — workload + log routes
└── ...
```

### Pattern 1: Unified WorkloadService (D-01)
**What:** Single service struct with methods per resource type
**When to use:** All Phase 8 workload operations
**Reference:** `services/cluster_service.go` for structural pattern

```go
// services/workload_service.go
type WorkloadService struct {
    registry *ClusterRegistry
}

func NewWorkloadService(registry *ClusterRegistry) *WorkloadService {
    return &WorkloadService{registry: registry}
}

// Methods follow naming: ListPods, GetPod, ListDeployments, GetDeployment,
// ListServices, GetService, ListConfigMaps, ListSecrets, GetPodLogs, StreamPodLogs
```

### Pattern 2: Cursor Pagination (D-04)
**What:** K8s API native `continue` token passed through
**When to use:** All list operations for WORKLOAD-01,03,05,06 and OVERVIEW-02

```go
// ListPods with cursor pagination
func (s *WorkloadService) ListPods(clusterID uint, namespace string, limit int, continueToken string, fieldSelector, labelSelector string) (*PodListResult, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    opts := &metav1.ListOptions{
        Limit:         int64(limit),
        Continue:      continueToken,
    }
    if fieldSelector != "" {
        opts.FieldSelector = fieldSelector
    }
    if labelSelector != "" {
        opts.LabelSelector = labelSelector
    }

    pods, err := client.CoreV1().Pods(namespace).List(context.Background(), *opts)
    if err != nil {
        return nil, err
    }

    return &PodListResult{
        Items:      pods.Items,
        Continue:   pods.ListMeta.Continue,
        Remaining:  pods.ListMeta.RemainingItemCount,
    }, nil
}
```

### Pattern 3: SSE Log Streaming (D-03)
**What:** HTTP SSE endpoint that writes log lines as server-sent events
**When to use:** LOGS-01, LOGS-02, LOGS-03 — container log retrieval

```go
// Log streaming via SSE — adapted from existing SSEService pattern
func HandleStreamPodLogs(c *gin.Context) {
    clusterID, _ := strconv.ParseUint(c.Param("cluster_id"), 10, 64)
    namespace := c.Param("namespace")
    podName := c.Param("pod")

    client, err := workloadSvc.registry.GetClientset(uint(clusterID))
    if err != nil {
        response.Error(c, 400, "invalid cluster")
        return
    }

    container := c.Query("container") // optional, first container if empty
    sinceSeconds := c.Query("sinceSeconds")
    tailLines := c.Query("tailLines") // default "100"

    opts := &corev1.PodLogOptions{
        Container: container,
        Follow:    true,           // LOGS-03: continuous stream
        Timestamps: true,
    }
    if sinceSeconds != "" {
        if n, err := strconv.ParseInt(sinceSeconds, 10, 64); err == nil {
            opts.SinceSeconds = &n
        }
    }
    if tailLines != "" {
        if n, err := strconv.ParseInt(tailLines, 10, 64); err == nil {
            opts.TailLines = &n
        }
    }

    req := client.CoreV1().Pods(namespace).GetLogs(podName, opts)
    logStream, err := req.Stream(context.Background())
    if err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    defer logStream.Close()

    c.Header("Content-Type", "text/event-stream")
    c.Header("Cache-Control", "no-cache")
    c.Header("Connection", "keep-alive")

    reader := bufio.NewReader(logStream)
    for {
        line, err := reader.ReadString('\n')
        if err != nil {
            break
        }
        // SSE format: event: log\ndata: <line>\n\n
        fmt.Fprintf(c.Writer, "event: log\ndata: %s\n\n", line)
        c.Writer.Flush()
    }
}
```

### Pattern 4: API Route Structure (D-02)
**What:** RESTful paths with cluster_id and namespace as path params
**When to use:** All workload endpoints

```
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/deployments/:deployment
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/services
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/services/:service
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/configmaps
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/secrets
GET  /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod/logs/stream
GET  /api/v1/k8s/clusters/:cluster_id/overview                    # cluster-level, no namespace
GET  /api/v1/k8s/clusters/:cluster_id/namespaces                  # namespace list
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| K8s API authentication | Custom token management | `ClusterRegistry.GetClientset()` | Handles decryption, caching, thread-safety |
| Pod event aggregation | Custom event merger | K8s Events API with `FieldSelector` | Events scoped to specific pods via `involvedObject` |
| Log streaming protocol | WebSocket or raw chunked | SSE | D-03 decision; existing SSEService infrastructure |
| Secret data decoding | Custom base64 decode | `string(secret.Data["key"])` | Go []byte already base64-decoded by K8s API |
| Node CPU/memory parsing | Custom metric extraction | `node.Status.Capacity` | Already structured in K8s API |

**Key insight:** client-go Typed Clients handle all serialization/deserialization. Secret data is already decoded to `[]byte` by the API server — do NOT re-decode base64 in application code.

## Common Pitfalls

### Pitfall 1: Missing Context Timeout
**What goes wrong:** K8s API calls hang indefinitely
**Why it happens:** `context.Background()` has no deadline; cluster network issues cause indefinite waits
**How to avoid:** Use `context.WithTimeout(ctx, 30*time.Second)` for each API call
**Warning signs:** Goroutines blocked on K8s API calls; request timeouts not enforced

### Pitfall 2: SSE Connection Not Flushing
**What goes wrong:** Logs appear in browser only after buffer fills or connection closes
**Why it happens:** `c.Writer.Flush()` not called after each write; default buffer is 0 but middleware may buffer
**How to avoid:** Explicit `c.Writer.Flush()` after each SSE message; disable gzip middleware for SSE routes
**Warning signs:** Browser receives no data until stream ends

### Pitfall 3: Events Scope Too Broad
**What goes wrong:** Pod events show events from other namespaces or cluster-level events
**Why it happens:** Events API is namespace-scoped but default ListOptions may return cluster-scoped events
**How to avoid:** Use `FieldSelector: "involvedObject.name=<pod>,involvedObject.namespace=<namespace>"` to filter
**Warning signs:** Events list shows unrelated events

### Pitfall 4: Secret Data Already Decoded
**What goes wrong:** Double base64 decoding — `base64.StdEncoding.DecodeString(string(data))`
**Why it happens:** K8s API server base64-decodes Secret data before sending; Go `string(secret.Data["key"])` is human-readable
**How to avoid:** Use `string(secret.Data["key"])` directly; only encode for display if needed
**Warning signs:** Displayed values look like `eyJ...` (still base64 encoded JSON)

### Pitfall 5: Cursor Pagination with Limit=0
**What goes wrong:** Empty result set returned instead of all items
**Why it happens:** `limit=0` passed to K8s API; K8s API interprets 0 as "return default page size"
**How to avoid:** Validate `limit > 0` before passing to ListOptions; reject limit < 0
**Warning signs:** First page returns fewer items than expected

## Code Examples

### Cluster Overview Stats (OVERVIEW-01, OVERVIEW-03)
```go
// Source: client-go patterns — Discovery API + CoreV1 Pod listing
func (s *WorkloadService) GetClusterOverview(clusterID uint) (*ClusterOverview, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    // API Server version
    version, _ := client.Discovery().ServerVersion()

    // Node count
    nodes, _ := client.CoreV1().Nodes().List(context.Background(), metav1.ListOptions{Limit: 1})
    nodeCount := int(nodes.Size())

    // Namespace count
    namespaces, _ := client.CoreV1().Namespaces().List(context.Background(), metav1.ListOptions{Limit: 1})
    nsCount := int(namespaces.Size())

    // Pod stats across all namespaces
    allPods, _ := client.CoreV1().Pods("").List(context.Background(), metav1.ListOptions{})
    var running, failed, pending int64
    for _, pod := range allPods.Items {
        switch pod.Status.Phase {
        case corev1.PodRunning:
            running++
        case corev1.PodFailed:
            failed++
        case corev1.PodPending:
            pending++
        }
    }

    return &ClusterOverview{
        APIServerVersion: version.GitVersion,
        NodeCount:        nodeCount,
        NamespaceCount:   nsCount,
        TotalPods:        int(allPods.Size()),
        RunningPods:       int(running),
        FailedPods:       int(failed),
        PendingPods:      int(pending),
    }, nil
}
```

### Pod Detail with Events (WORKLOAD-02)
```go
// Source: client-go — Pod get + Events list with FieldSelector
func (s *WorkloadService) GetPodWithEvents(clusterID uint, namespace, podName string) (*PodDetail, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    pod, err := client.CoreV1().Pods(namespace).Get(context.Background(), podName, metav1.GetOptions{})
    if err != nil {
        return nil, err
    }

    // Events filtered to this pod
    eventOpts := &metav1.ListOptions{
        FieldSelector: fmt.Sprintf("involvedObject.name=%s,involvedObject.namespace=%s,involvedObject.kind=Pod",
            podName, namespace),
    }
    events, _ := client.CoreV1().Events(namespace).List(context.Background(), *eventOpts)

    return &PodDetail{
        Pod:     pod,
        Events:  events.Items,
    }, nil
}
```

### Field + Label Selector Usage (WORKLOAD-07)
```go
// Source: client-go metav1.ListOptions — FieldSelector and LabelSelector are standard
opts := &metav1.ListOptions{
    FieldSelector: "metadata.name=my-pod",           // exact name match
    LabelSelector: "app=nginx,env=prod",             // AND label match
}
// Both can be combined; empty string = no filter for that selector
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| REST client (deprecated) | Typed Client (client-go v0.32.0) | Pre-project | Type safety for K8s resources |
| Page-based pagination | Cursor (continue token) pagination | D-04 decision | Better performance for large datasets |
| WebSocket for all streaming | SSE for logs, WebSocket reserved | D-03 decision | Simpler HTTP compatibility for logs |

**Deprecated/outdated:**
- `client-go/rest` low-level client: use Typed Client instead
- `kubernetes.Clientset` direct HTTP calls: typed methods are safer

## Open Questions

1. **Node CPU/memory format**
   - What we know: `node.Status.Capacity` contains `corev1.ResourceList` with `cpu` and `memory` keys
   - What's unclear: Display format (cores vs millicores, bytes vs Gi/Mi)
   - Recommendation: Return raw `resource.Quantity` values; let frontend format

2. **Namespace list API path**
   - What we know: Cluster-level resource (no namespace scope)
   - What's unclear: Should be `/clusters/:id/namespaces` or `/clusters/:id/namespaces/list`
   - Recommendation: `GET /api/v1/k8s/clusters/:cluster_id/namespaces` — standard REST

3. **Events aging/filtering**
   - What we know: Events have `lastTimestamp` and `type` (Normal/Warning)
   - What's unclear: Should we filter to last 24h by default?
   - Recommendation: Return all events; frontend can filter by time

## Environment Availability

Step 2.6: SKIPPED — Phase 8 is pure Go code using existing k8s client-go library already in go.mod. No external dependencies beyond existing infrastructure (MySQL for cluster registry already available, SSE service already initialized).

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Go | Runtime | ✓ | 1.25.0 | — |
| k8s.io/client-go | K8s API calls | ✓ | v0.32.0 | — |
| ClusterRegistry | Clientset access | ✓ | existing | — |
| SSE Service | Log streaming | ✓ | existing | — |

**Missing dependencies with no fallback:**
- None identified

**Missing dependencies with fallback:**
- None identified

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None — tests use existing `services/` patterns |
| Quick run command | `go test ./services/... -run Workload -v -count=1` |
| Full suite command | `go test ./... -count=1` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| OVERVIEW-01 | Get cluster API version, node/namespace counts | unit | `go test ./services/... -run TestGetClusterOverview` | ❌ Wave 0 |
| OVERVIEW-02 | List nodes with CPU/memory | unit | `go test ./services/... -run TestListNodes` | ❌ Wave 0 |
| OVERVIEW-03 | Aggregate pod status counts | unit | `go test ./services/... -run TestGetPodStats` | ❌ Wave 0 |
| WORKLOAD-01 | List pods with pagination | unit | `go test ./services/... -run TestListPods` | ❌ Wave 0 |
| WORKLOAD-02 | Get pod with containers/events | unit | `go test ./services/... -run TestGetPodDetail` | ❌ Wave 0 |
| WORKLOAD-03 | List deployments | unit | `go test ./services/... -run TestListDeployments` | ❌ Wave 0 |
| WORKLOAD-04 | Get deployment detail | unit | `go test ./services/... -run TestGetDeploymentDetail` | ❌ Wave 0 |
| WORKLOAD-05 | List services | unit | `go test ./services/... -run TestListServices` | ❌ Wave 0 |
| WORKLOAD-06 | List configmaps/secrets | unit | `go test ./services/... -run TestListConfigMaps` | ❌ Wave 0 |
| WORKLOAD-07 | Filter by field/label selector | unit | `go test ./services/... -run TestWorkloadFilter` | ❌ Wave 0 |
| LOGS-01 | Get pod logs | unit | `go test ./services/... -run TestGetPodLogs` | ❌ Wave 0 |
| LOGS-02 | Logs with sinceSeconds | unit | `go test ./services/... -run TestGetPodLogsSince` | ❌ Wave 0 |
| LOGS-03 | Stream logs via SSE | manual | Browser test or `curl` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** `go test ./services/... -run <task> -v -count=1` (fast, under 10s)
- **Per wave merge:** `go test ./services/... -count=1` (all workload tests)
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `services/workload_service_test.go` — covers all WORKLOAD-* and OVERVIEW-* tests
- [ ] `services/workload_service.go` — implementation of WorkloadService
- [ ] Framework install: N/A — Go standard testing already available

## Sources

### Primary (HIGH confidence)
- `services/cluster_registry.go` — GetClientset pattern, existing code
- `services/cluster_service.go` — Service layer pattern, existing code
- `pkg/kube/client.go` — REST config builder, existing code
- `go.mod` — k8s.io/client-go v0.32.0, confirmed current
- CONTEXT.md D-01 through D-05 — locked decisions

### Secondary (MEDIUM confidence)
- client-go Typed Client usage — standard K8s API patterns, widely documented
- SSE streaming pattern — adapted from existing `services/sse_service.go`

### Tertiary (LOW confidence)
- None — all critical information verified via existing codebase

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — k8s.io/client-go v0.32.0 already in go.mod
- Architecture: HIGH — follows existing ClusterService pattern exactly
- Pitfalls: MEDIUM — documented from K8s API general knowledge, not verified against specific failure cases

**Research date:** 2026-04-27
**Valid until:** 2026-05-27 (30 days — stable API)
