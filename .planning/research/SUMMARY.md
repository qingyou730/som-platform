# Project Research Summary

**Project:** SOM-Platform v1.2 K8s Multi-Cluster Management
**Domain:** Kubernetes Multi-Cluster Management for Ops Platform
**Researched:** 2026-04-27
**Confidence:** MEDIUM

## Executive Summary

K8s multi-cluster management for SOM-Platform requires a dedicated cluster service layer that wraps `client-go` to handle multiple Kubernetes clusters via encrypted Kubeconfig storage. The platform differentiates itself as a lightweight web-based unified ops entry portal (not full platform like Rancher), integrating with existing SSH automation and monitoring capabilities. Expert implementation uses the **Cluster Registry pattern** with per-cluster `Clientset` instances, encrypted kubeconfig storage following SSH credential patterns, and client-side rate limiting to prevent API server saturation.

The recommended approach prioritizes table-stakes features (cluster connectivity, health overview, workload listing, container logs) before differentiators (topology visualization, YAML editor). Key risks include kubeconfig credential exposure (must encrypt from day one), cross-cluster context contamination (must use per-request client creation), and API version compatibility (must implement discovery-first pattern for older clusters).

## Key Findings

### Recommended Stack

The K8s integration stack is well-established with official client-go libraries. Backend uses `k8s.io/client-go` v0.32.x for all Kubernetes API interactions, `helm.sh/helm/v3` v3.17.x for Helm release management, and `k8s.io/api` + `k8s.io/apimachinery` as required dependencies. Frontend visualization uses `@xyflow/react` v12.x for workload topology (best React graph library). Encryption follows existing SSH credential pattern with AES-256-GCM, storing encryption key in Kubernetes Secret.

**Core technologies:**
- **client-go v0.32.x**: Official Kubernetes Go SDK — required for all K8s interactions, supports typed/dynamic clients
- **helm.sh/helm/v3 v3.17.x**: Native Go Helm library — preferred over helm exec for security and testability
- **@xyflow/react v12.x**: Topology visualization — best React graph library for Pod topology diagrams
- **AES-256-GCM encryption**: Kubeconfig storage — same pattern as SSH credentials, master key in K8s Secret

### Expected Features

**Must have (table stakes):**
- **Cluster Connectivity** — kubeconfig upload, secure storage, connection test per cluster
- **Cluster Health Overview** — node count, pod status summary, namespace count per cluster
- **Workload Listing** — list pods, deployments, services, configmaps per cluster/namespace
- **Resource Detail View** — container status, events, labels, annotations for single resource
- **Container Logs** — view logs for specific pod/container (streaming or refresh-based)

**Should have (competitive):**
- **Multi-Cluster Aggregated View** — unified dashboard showing resources across all clusters
- **HPA Management** — view and adjust HorizontalPodAutoscaler configurations
- **Resource Events Timeline** — chronological view of deployment events, errors, restarts

**Defer (v2+):**
- **Topology Visualization** — high complexity, valuable for ops teams managing complex microservices
- **YAML Editor with Validation** — high complexity, valuable for GitOps workflows
- **Helm Release Management** — valuable but requires Helm expertise; add when chart management is pain point
- **YAML Apply with Diff Preview** — depends on YAML Editor, adds significant dry-run infrastructure

### Architecture Approach

The architecture follows existing MVC patterns with `models/` for cluster metadata, `services/` for client-go RESTConfig management and cluster operations, `controllers/` for HTTP handlers, and `routes/` for registration. A **ClusterRegistry** singleton manages thread-safe in-memory mapping of cluster IDs to `Clientset` instances. Kubeconfig storage uses AES-256-GCM encryption (same as SSH credentials). Frontend integrates as new `/kubernetes` section with global cluster context selector.

**Major components:**
1. **ClusterRegistry** (`services/cluster_registry.go`) — Thread-safe per-cluster Clientset cache, lazy initialization
2. **WorkloadService** (`services/workload_service.go`) — Stateless Pod/Deployment/Service/ConfigMap/HPA operations
3. **K8sController** (`controllers/k8s_controller.go`) — HTTP handlers, follows existing handler signature pattern
4. **Kubeconfig encryption** (`pkg/crypto/aes.go`) — Reused from SSH credential pattern

### Critical Pitfalls

1. **Kubeconfig Credential Storage Without Encryption** — Kubeconfigs contain bearer tokens/certs; storing plain text = full cluster compromise if DB leaked. Prevention: AES-256-GCM encryption, key from K8s Secret, never log kubeconfig content.

2. **No Cluster Context Isolation** — Single global Clientset shared across requests causes cross-cluster contamination. Prevention: Per-request client creation via `clientcmd.RESTConfigFromKubeConfig()`, no package-level global variables.

3. **Inadequate Rate Limiting** — Uncontrolled API calls saturate K8s API server token bucket (default 400 QPS). Prevention: Set `rest.Config.QPS=50` and `Burst=100`, implement client-side rate limiting.

4. **Skipping API Group Version Validation** — Hardcoded API versions fail on older clusters (e.g., `apps/v1` unavailable before K8s 1.16). Prevention: Dynamic client discovery before API calls, graceful degradation.

5. **YAML Apply Without Dry-Run** — Direct apply causes immediate production disruption. Prevention: Always server-side dry-run (`--dry-run=server`) before actual apply, show diff, implement explicit confirmation for destructive operations.

## Implications for Roadmap

Based on research, suggested phase structure:

### Phase 1: Data Models and Kubeconfig Foundation
**Rationale:** Security cannot be retrofitted. Cluster connectivity is foundational to all other features.
**Delivers:** K8sCluster model with encrypted kubeconfig, ClusterRegistry, ClusterService CRUD, health check endpoint
**Addresses:** Cluster Connectivity, Cluster Health Overview, Pitfall 11 (kubeconfig encryption), Pitfall 12 (context isolation), Pitfall 16 (YAML apply safety)
**Avoids:** Encoding kubeconfig as base64, global Clientset, no dry-run validation

### Phase 2: Workload Service Layer
**Rationale:** Core daily operations depend on Pod/Deployment/Service listing. Must implement informer cleanup from start.
**Delivers:** WorkloadService with Pod/Deployment/Service/ConfigMap/HPA operations, namespace filtering, container logs
**Addresses:** Workload Listing, Resource Detail View, Container Logs, Pitfall 13 (rate limiting), Pitfall 14 (API version validation), Pitfall 15 (informer cleanup)
**Implements:** Per-cluster Clientset via ClusterRegistry, typed clients for known resources

### Phase 3: YAML Operations and Frontend Foundation
**Rationale:** YAML editing is high-complexity differentiator; frontend integration requires API contracts first.
**Delivers:** YAML apply with dry-run, YAML validation endpoint, frontend cluster selector component, workload list pages
**Addresses:** Namespace Filtering, Search/Filter Resources (partial)
**Uses:** Dynamic client for unstructured YAML apply, @xyflow/react for future topology

### Phase 4: Helm Integration
**Rationale:** Helm management valuable but not table-stakes; depends on core cluster operations working.
**Delivers:** HelmService, release list/upgrade/rollback, Helm release tracking per cluster
**Addresses:** Helm Release Management (P3 defer)
**Uses:** helm.sh/helm/v3 SDK

### Phase 5: Advanced Features and Frontend Polish
**Rationale:** Topology visualization and advanced features depend on solid workload foundation.
**Delivers:** WorkloadTopology component, multi-cluster aggregated view, HPA management, events timeline
**Addresses:** Topology Visualization, Multi-Cluster Aggregated View, HPA Management, Resource Events Timeline

### Phase Ordering Rationale

- **Cluster foundation before workload operations** — Cluster connectivity is dependency for all K8s operations; security patterns must be established first
- **Workload service before YAML/Helm** — Core CRUD operations must work before advanced management features
- **Backend before frontend** — API contracts defined in backend phases guide frontend implementation
- **Pitfall prevention in Phase 1** — Encryption, context isolation, rate limiting, API discovery all addressed in foundation

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (Kubeconfig Foundation):** Kubeconfig parsing edge cases (exec credentials, multiple contexts), key rotation strategy
- **Phase 2 (Workload Service):** Pagination strategy for large namespaces, informer resync period tuning
- **Phase 4 (Helm Integration):** Embedded Helm SDK vs CLI proxy decision, Helm release ownership tracking

Phases with standard patterns (skip research-phase):
- **Phase 2 (Workload Service):** client-go typed client patterns are well-documented
- **Phase 3 (YAML Operations):** Kubernetes dry-run is standard kubectl pattern

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | client-go, Helm SDK, @xyflow/react all official/maintained libraries with clear documentation |
| Features | MEDIUM | Based on competitor analysis and K8s best practices; web verification blocked |
| Architecture | MEDIUM | client-go patterns well-understood; multi-cluster registry pattern requires validation |
| Pitfalls | MEDIUM-HIGH | Based on SSH credential patterns already implemented in project; K8s-specific pitfalls from training |

**Overall confidence:** MEDIUM

### Gaps to Address

- **Helm embedded vs CLI proxy**: Need to decide between embedding `helm.sh/helm/v3` SDK or proxying to `helm` binary. Embedded is cleaner but adds complexity.
- **Cross-cluster search fan-out**: When user searches "pod X across all clusters," need timeout and aggregation strategy.
- **Cluster credential rotation**: Kubeconfigs expire; mechanism to update without delete/re-add needed.
- **Pod exec/terminal**: Real terminal inside pods (like `kubectl exec`) requires WebSocket proxy — out of scope for v1.2 but architecture should consider.

## Sources

### Primary (HIGH confidence)
- [kubernetes/client-go](https://github.com/kubernetes/client-go) — client-go library, Cluster Registry patterns
- [helm/helm](https://github.com/helm/helm) — Helm Go SDK v3.17.x
- [xyflow/react](https://github.com/xyflow/react) — @xyflow/react v12.x

### Secondary (MEDIUM confidence)
- [STACK.md](./STACK.md) — Technology recommendations with version compatibility
- [FEATURES.md](./FEATURES.md) — Feature landscape, MVP definition, competitor analysis
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Component responsibilities, data flow, API design
- [PITFALLS.md](./PITFALLS.md) — K8s-specific pitfalls with phase mapping

### Tertiary (LOW confidence)
- Kubesphere/Rancher/Lens feature comparison — web verification blocked, based on training knowledge
- API version availability across K8s 1.22-1.32 — needs testing against actual cluster versions

---
*Research completed: 2026-04-27*
*Ready for roadmap: yes*
