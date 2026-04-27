# Feature Research: K8s Multi-Cluster Management

**Domain:** K8s Multi-Cluster Management (SOM-Platform v1.2)
**Researched:** 2026-04-27
**Confidence:** MEDIUM (based on training knowledge; web verification blocked)

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Cluster Connectivity Management** | Users need to connect multiple K8s clusters via kubeconfig upload/import | LOW | Standard kubeconfig parsing, secure storage of credentials |
| **Cluster Health Overview** | Basic dashboard showing node count, pod count, namespace count per cluster | LOW | Use client-go API to fetch basic cluster stats |
| **Workload Listing (Pod/Deployment/Service)** | Core K8s resources users manage daily | LOW | Standard list/watch operations via client-go |
| **Resource Detail View** | Inspect container status, events, labels, annotations | LOW | Aggregate data from multiple API calls |
| **Namespace Filtering** | View resources scoped to specific namespaces | LOW | Standard K8s namespace scoping |
| **Container Logs** | View pod/container logs for debugging | LOW | Streaming logs via client-go |
| **Search/Filter Resources** | Find specific resources across clusters | MEDIUM | Client-side filtering or server-side label selectors |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Topology Visualization** | Visual representation of workload relationships (Deployment -> ReplicaSet -> Pod -> Service/ConfigMap) | HIGH | Web-based graph visualization (D3.js, Cytoscape.js). CRITICAL for unified ops view across microservices. |
| **YAML Editor with Validation** | In-browser YAML editing with K8s schema validation and dry-run before apply | HIGH | Requires K8s JSON schema, monaco-editor or CodeMirror, server-side dry-run |
| **Helm Release Management** | Install, upgrade, rollback, delete Helm charts with revision history | MEDIUM | Helm v3 REST API or exec Helm CLI; Tiller-less architecture |
| **HPA Management** | View and adjust HorizontalPodAutoscaler configurations | MEDIUM | Fetch HPA specs, update min/max replicas, trigger scale events |
| **Multi-Cluster Aggregated View** | Unified dashboard showing resources across all clusters | MEDIUM | Parallel API calls to all clusters, aggregate results |
| **YAML Apply with Diff Preview** | Show changes before applying modified YAML | MEDIUM | Server-side dry-run (kubectl --dry-run=server) |
| **Resource Events Timeline** | Chronological view of deployment events, errors, restarts | MEDIUM | Aggregate events across namespaces |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Full Cluster Provisioning** | "We want to create clusters from the UI" | Extremely complex, overlaps with Terraform/Ansible, security implications | Keep using IaC tools; platform manages only existing clusters |
| **Real-time Log Streaming for Everything** | "Show all logs in real-time" | WebSocket complexity, bandwidth, alert fatigue | On-demand log viewing per pod; alerts for errors only |
| **Deep Node/PV Management** | "Manage nodes and persistent volumes" | Too low-level for unified ops platform | Reference to specialized tools; display read-only status |
| **In-Platform Image Registry** | "Manage container images" | Duplicate artifact of Harbor/Docker Hub | Provide links to external registries |
| **Multi-tenant Namespace Isolation** | "Isolate teams per namespace" | Complex RBAC, not v1 scope | LDAP integration (v2); current v1 is single-company |

## Feature Dependencies

```
[Cluster Connectivity]
    └──requires──> [Cluster Health Overview]
                          └──requires──> [Workload Listing]
                                                    ├──requires──> [Resource Detail View]
                                                    ├──requires──> [Container Logs]
                                                    └──enhances──> [Multi-Cluster Aggregated View]

[Topology Visualization]
    └──requires──> [Workload Listing]
    └──requires──> [Resource Detail View]

[YAML Editor with Validation]
    └──requires──> [Cluster Connectivity]
    └──enhances──> [YAML Apply with Diff Preview]

[Helm Release Management]
    └──requires──> [Cluster Connectivity]

[HPA Management]
    └──requires──> [Workload Listing]
    └──requires──> [Cluster Connectivity]
```

### Dependency Notes

- **Cluster Connectivity is foundational:** All other features require successful cluster connection
- **Topology Visualization requires Workload Listing:** Cannot draw relationships without knowing what workloads exist
- **YAML Editor is enhanced by Diff Preview:** Users should see changes before apply
- **Multi-Cluster Aggregated View enhances Cluster Health:** Builds on basic connectivity to aggregate data

## MVP Definition

### Launch With (v1.2)

Minimum viable product -- what's needed to validate the concept.

- [ ] **Cluster Connectivity** -- kubeconfig upload and secure storage; connection test per cluster
- [ ] **Cluster Health Overview** -- node count, pod status summary, namespace count per cluster
- [ ] **Workload Listing** -- list pods, deployments, services, configmaps per cluster/namespace
- [ ] **Resource Detail View** -- container status, events, labels, annotations for single resource
- [ ] **Container Logs** -- view logs for a specific pod/container (streaming or refresh-based)

### Add After Validation (v1.2.x)

Features to add once core is working.

- [ ] **Multi-Cluster Aggregated View** -- add when supporting 3+ clusters; unified resource view
- [ ] **HPA Management** -- add when teams request autoscaling adjustments; needs HPA API integration
- [ ] **Resource Events Timeline** -- add when debugging workflows identified; needs event aggregation

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] **Topology Visualization** -- high complexity, valuable for ops teams managing complex microservices
- [ ] **YAML Editor with Validation** -- high complexity, valuable for GitOps workflows
- [ ] **Helm Release Management** -- valuable but requires Helm expertise; add when chart management is pain point
- [ ] **YAML Apply with Diff Preview** -- depends on YAML Editor; adds significant complexity with dry-run infrastructure

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Cluster Connectivity | HIGH | LOW | P1 |
| Cluster Health Overview | HIGH | LOW | P1 |
| Workload Listing | HIGH | LOW | P1 |
| Resource Detail View | HIGH | LOW | P1 |
| Container Logs | HIGH | LOW | P1 |
| Namespace Filtering | MEDIUM | LOW | P1 |
| Search/Filter Resources | MEDIUM | MEDIUM | P2 |
| Multi-Cluster Aggregated View | MEDIUM | MEDIUM | P2 |
| HPA Management | MEDIUM | MEDIUM | P2 |
| Resource Events Timeline | MEDIUM | MEDIUM | P2 |
| YAML Editor with Validation | HIGH | HIGH | P3 |
| Topology Visualization | HIGH | HIGH | P3 |
| Helm Release Management | MEDIUM | MEDIUM | P3 |
| YAML Apply with Diff Preview | HIGH | HIGH | P3 |

**Priority key:**
- P1: Must have for launch (Table Stakes)
- P2: Should have, add when possible (Enhanced Table Stakes)
- P3: Nice to have, future consideration (Differentiators)

## Competitor Feature Analysis

| Feature | Rancher | Lens (Mirantis) | Kubesphere | SOM-Platform v1.2 |
|---------|---------|-----------------|------------|------------------|
| Multi-cluster connectivity | YES | YES | YES | YES (kubeconfig upload) |
| Cluster health dashboard | YES | YES | YES | YES |
| Workload listing | YES | YES | YES | YES |
| Container logs | YES | YES | YES | YES |
| Topology visualization | Partial | NO | YES | Planned (P3) |
| YAML editor | YES | YES (terminal) | YES | Planned (P3) |
| Helm management | YES | Partial | YES | Planned (P3) |
| HPA management | YES | NO | YES | Planned (P2) |
| Aggregated multi-cluster view | YES | NO | YES | Planned (P2) |

**Competitive Gap Analysis:**
- **Rancher** -- Full-featured but complex; targets platform teams; self-hosted required
- **Lens** -- Developer-focused desktop app; no web UI; good for local debugging
- **Kubesphere** -- Full platform; heavy installation; over-engineered for unified entry portal

**SOM-Platform Opportunity:**
- Lightweight web-based entry portal (not full platform)
- Unified view across tools (monitoring, SSH automation already built)
- Differentiate on unified ops experience, not feature completeness

## Sources

- [Kubernetes Documentation - Cluster Administration](https://kubernetes.io/docs/concepts/cluster-administration/) -- K8s concepts (UNVERIFIED due to fetch block)
- [Rancher Multi-Cluster Management](https://www.rancher.com/products/multi-cluster-management) -- Feature reference (UNVERIFIED)
- [Lens Kubernetes IDE](https://k8slens.dev/) -- Desktop multi-cluster tool reference (UNVERIFIED)
- [Kubesphere Multi-Tenant Quickstart](https://kubesphere.io/) -- Multi-cluster reference (UNVERIFIED)

**Note:** Web search verification blocked; research based on training knowledge. Confidence MEDIUM. Recommend verification with K8s documentation before implementation.

---
*Feature research for: K8s Multi-Cluster Management v1.2*
*Researched: 2026-04-27*
