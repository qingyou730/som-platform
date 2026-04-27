---
phase: 07-data-models-kubeconfig-foundation
plan: 01
subsystem: K8s Cluster Management Foundation
tags: [k8s, cluster, kubeconfig, client-go, encryption]
dependency_graph:
  requires: []
  provides:
    - K8sCluster model (models/k8s_cluster.go)
    - ClusterRegistry (services/cluster_registry.go)
    - Kubeconfig parser (services/kubeconfig_parser.go)
    - RESTConfig builder (pkg/kube/client.go)
  affects:
    - Phase 08: Workload Service Layer
    - Phase 09: HPA Management
    - Phase 10: Frontend Integration
tech_stack:
  added:
    - k8s.io/client-go (pending go get)
    - k8s.io/apimachinery (pending go get)
key_files:
  created:
    - models/k8s_cluster.go (61 lines)
    - pkg/kube/client.go (27 lines)
    - services/kubeconfig_parser.go (86 lines)
    - services/cluster_registry.go (108 lines)
  modified:
    - models/init.go (+1 line, K8sCluster AutoMigrate)
decisions:
  - id: D-01
    decision: kubeconfig stored encrypted with AES-256-GCM
    rationale: SEC-01 requirement - sensitive credential must not be exposed
  - id: D-02
    decision: ParseKubeconfig extracts all contexts as independent records
    rationale: Multi-context kubeconfig support, each context becomes a cluster entry
  - id: D-05
    decision: ClusterRegistry pattern for per-cluster Clientset caching
    rationale: Thread-safe access with RWMutex, avoids repeated REST config building
metrics:
  duration: ~
  completed: "2026-04-27"
  tasks: 5
  commits: 5
---

# Phase 07 Plan 01 Summary: K8s Cluster Foundation

## One-liner

K8sCluster model with AES-256-GCM encrypted kubeconfig, ClusterRegistry with thread-safe Clientset caching, kubeconfig parser extracting all contexts as independent records.

## What Was Built

### models/k8s_cluster.go
- `K8sCluster` struct with encrypted `Kubeconfig` field (`json:"-"` ensures NEVER exposed)
- `ClusterStatus` type with constants: `Pending`, `Online`, `Offline`
- `K8sClusterResponse` for API exposure (excludes Kubeconfig)
- `ToResponse()` method for safe conversion

### models/init.go
- Added `&K8sCluster{}` to AutoMigrate list

### pkg/kube/client.go
- `BuildRESTConfig(kubeconfigBytes []byte)` - writes kubeconfig to temp file (clientcmd requires file path), builds `*rest.Config`
- Defers cleanup of temp file

### services/kubeconfig_parser.go
- `ParseKubeconfig(kubeconfigContent string)` - parses YAML, extracts all contexts as `ClusterRecord` slice
- `ValidateKubeconfig(kubeconfigContent string)` - validates by attempting to build REST config
- `ClusterRecord` struct contains ContextName, ClusterName, Server, CertificateAuthorityData, ClientCertificateData, ClientKeyData, Token

### services/cluster_registry.go
- `ClusterRegistry` struct with `sync.RWMutex` and `clients map[uint]*kubernetes.Clientset`
- `NewClusterRegistry(db *gorm.DB, aesKey string)` constructor
- `GetClientset(clusterID uint)` - cached access, thread-safe
- `RemoveClientset(clusterID uint)` - removes from cache
- `TestConnection(clusterID uint)` - health check via `DiscoveryV1().ServerVersion()`
- `BuildClientsetFromCluster(cluster *K8sCluster, aesKey string)` helper

## Deviations from Plan

None - plan executed exactly as written.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 4321843 | feat(phase7-01): add K8sCluster model with encrypted kubeconfig field |
| 2 | 755926a | feat(phase7-01): add K8sCluster to AutoMigrate |
| 3 | 4663d60 | feat(phase7-01): add BuildRESTConfig for kubeconfig to REST config |
| 4 | ac83a5b | feat(phase7-01): add kubeconfig parser with ParseKubeconfig function |
| 5 | b916aec | feat(phase7-01): add ClusterRegistry for multi-cluster Clientset management |

## Requirements Satisfied

| Requirement | Description | Status |
|-------------|-------------|--------|
| CLUSTER-01 | K8sCluster data model | Implemented |
| CLUSTER-02 | Kubeconfig encrypted storage | Implemented (AES-256-GCM) |
| SEC-01 | Sensitive data never in JSON response | Implemented (json:"-") |

## Known Stubs

None.

## Self-Check

- [x] models/k8s_cluster.go has K8sCluster model with Kubeconfig field using json:"-" tag
- [x] models/init.go includes K8sCluster in AutoMigrate
- [x] pkg/kube/client.go has BuildRESTConfig using client-go clientcmd
- [x] services/kubeconfig_parser.go has ParseKubeconfig extracting all contexts
- [x] services/cluster_registry.go has thread-safe ClusterRegistry with GetClientset/RemoveClientset
