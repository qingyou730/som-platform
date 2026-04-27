# Architecture Research: K8s Multi-Cluster Management

**Domain:** Kubernetes Multi-Cluster Management Integration
**Project:** SOM-Platform (Smart Operations Management Platform)
**Researched:** 2026-04-27
**Confidence:** MEDIUM (based on client-go patterns and K8s architecture principles; web search unavailable for verification)

---

## Executive Summary

K8s multi-cluster management for SOM-Platform requires a **dedicated cluster service layer** that wraps `client-go` to handle multiple Kubernetes clusters via encrypted Kubeconfig storage. The architecture follows the existing MVC pattern: `models/` for cluster metadata, `services/` for client-go RESTConfig management and cluster operations, `controllers/` for HTTP handlers, and `routes/` for registration. Frontend integrates as a new sidebar section (`/kubernetes`) with cluster context selector and per-cluster workload management pages.

**Key architectural decision:** Use a **cluster registry pattern** where each registered cluster has its own `client-go.Clientset` instance, instantiated on-demand from decrypted Kubeconfig. This avoids modifying the platform's own K8s deployment context and keeps cluster isolation clean.

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Frontend (React)                            │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │ClusterSelect │  │WorkloadPages │  │YAMLEditor   │              │
│  │ContextSwitch│  │Pod/Deploy/Svc│  │ HelmRelease │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
├─────────┴─────────────────┴─────────────────┴────────────────────────┤
│                         API Layer (Gin)                               │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │              K8sController (HTTP Handlers)                    │   │
│  └──────────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────┤
│                       Service Layer                                  │
├──────────────┬──────────────────────┬───────────────────────────────┤
│ ClusterSvc   │  WorkloadSvc         │  HelmSvc                      │
│ - Registry   │  - Pod/Deploy/Svc    │  - List/Release               │
│ - RESTConfig │  - ConfigMap/Secret  │  - Install/Upgrade            │
│ - Health     │  - HPA               │  - Rollback                   │
└──────┬───────┴──────────┬───────────┴───────────────┬──────────────┘
       │                  │                          │
├──────┴──────────────────┴──────────────────────────┴────────────────┤
│                        Model Layer                                   │
├─────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐      │
│  │ K8sCluster      │  │ EncryptedSecret │  │ AuditLog        │      │
│  │ (MySQL)         │  │ (Kubeconfig)   │  │ (K8s Ops)      │      │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘      │
└─────────────────────────────────────────────────────────────────────┘
       │
       ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Kubernetes Clusters (External)                     │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │ Cluster-A   │  │ Cluster-B   │  │ Cluster-C   │              │
│  │ (Prod)      │  │ (Staging)   │  │ (Dev)       │              │
│  └──────────────┘  └──────────────┘  └──────────────┘              │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| `models.K8sCluster` | Cluster metadata, encrypted Kubeconfig, status | MySQL model |
| `services.ClusterRegistry` | In-memory map of clusterName -> `client-go.Clientset`, thread-safe | Singleton or scoped service |
| `services.ClusterService` | CRUD for clusters, encryption/decryption, health checks | Wraps CredentialService pattern |
| `services.WorkloadService` | Pod/Deployment/Service/ConfigMap/Secret/HPA operations | Per-cluster client-go calls |
| `services.HelmService` | Helm release management (list, install, upgrade, rollback) | go-helm client |
| `controllers.K8sController` | HTTP handlers for cluster and workload APIs | Standard Gin handlers |
| `routes.RegisterK8sRoutes` | Route registration with JWT/Casbin middleware | Follows existing pattern |

---

## Recommended Project Structure

```
som-platform/
├── models/
│   ├── k8s_cluster.go          # Cluster model (name, kubeconfig encrypted, annotations)
│   └── init.go                 # AutoMigrate K8sCluster
├── services/
│   ├── cluster_registry.go     # Thread-safe cluster client registry
│   ├── cluster_service.go      # Cluster CRUD + health checks
│   ├── workload_service.go     # Pod/Deployment/Service/ConfigMap/HPA operations
│   ├── helm_service.go         # Helm release management
│   └── crypto/
│       └── aes.go              # Already exists, reuse for kubeconfig
├── controllers/
│   └── k8s_controller.go       # HTTP handlers
├── routes/
│   ├── k8s.go                  # Route registration
│   └── router.go               # Add k8s routes in Setup()
└── pkg/
    └── kube/                   # Kubernetes client utilities
        ├── client.go           # RESTConfig builder from kubeconfig
        └── types.go            # K8s resource types for API responses

frontend/src/
├── pages/
│   └── Kubernetes/
│       ├── index.tsx           # Cluster overview dashboard
│       ├── clusters/
│       │   ├── ClusterListPage.tsx
│       │   ├── ClusterDetailPage.tsx
│       │   ├── ClusterForm.tsx          # Add/edit cluster modal
│       │   └── components/
│       │       └── KubeconfigUploader.tsx
│       ├── workloads/
│       │   ├── PodListPage.tsx
│       │   ├── DeploymentListPage.tsx
│       │   ├── ServiceListPage.tsx
│       │   ├── ConfigMapListPage.tsx
│       │   └── HPAForm.tsx
│       ├── topology/
│       │   └── WorkloadTopology.tsx      # Pod relationship visualization
│       └── releases/
│           ├── HelmReleasesPage.tsx
│           └── HelmReleaseDetail.tsx
├── components/
│   └── kubernetes/
│       ├── ClusterSelector.tsx  # Context switcher (like kubectl ctx)
│       ├── YamlEditor.tsx      # Monaco-based YAML editor
│       └── ResourceTable.tsx   # Generic K8s resource table
├── api/
│   └── kubernetes.ts           # K8s API client methods
├── hooks/
│   ├── useKubernetes.ts         # Cluster list + context
│   ├── useWorkloads.ts         # Pod/Deployment data hooks
│   └── useHelm.ts              # Helm releases hook
└── stores/
    └── kubernetesStore.ts       # Zustand store for current cluster context
```

### Structure Rationale

- **`services/cluster_registry.go`:** Central registry for `Clientset` instances. Thread-safe with `sync.RWMutex`. Enables lazy initialization and caching of cluster clients.
- **`services/workload_service.go`:** Stateless service that accepts cluster context. Follows existing service pattern (like `credential_svc.go`) but operates on remote K8s APIs.
- **`models/k8s_cluster.go`:** Stores cluster metadata + encrypted Kubeconfig. Kubeconfig encryption follows the same AES-256-GCM pattern as SSH credentials.
- **`frontend/pages/Kubernetes/`:** Isolated section under `/kubernetes` prefix, separate from `/operations` (SSH automation). Clear separation of concerns.
- **`frontend/components/kubernetes/ClusterSelector.tsx`:** Global context switcher (like kubectl context). Zustand store persists selected cluster across page navigations.

---

## New Components vs Modified Components

### New Components (v1.2)

| Component | File | Purpose |
|-----------|------|---------|
| K8sCluster model | `models/k8s_cluster.go` | Cluster metadata + encrypted kubeconfig |
| ClusterRegistry | `services/cluster_registry.go` | Thread-safe Clientset cache |
| ClusterService | `services/cluster_service.go` | Cluster CRUD + health checks |
| WorkloadService | `services/workload_service.go` | Pod/Deployment/Service/ConfigMap/HPA |
| HelmService | `services/helm_service.go` | Helm release management |
| KubeClient utility | `pkg/kube/client.go` | RESTConfig from kubeconfig |
| K8sController | `controllers/k8s_controller.go` | HTTP handlers |
| K8s routes | `routes/k8s.go` | Route registration |
| Frontend pages | `pages/Kubernetes/*` | K8s management UI |
| Frontend API | `api/kubernetes.ts` | K8s API client |
| Kubernetes store | `stores/kubernetesStore.ts` | Cluster context state |

### Modified Components (v1.2)

| Component | Change |
|-----------|--------|
| `models/init.go` | Add `AutoMigrate(&K8sCluster{})` |
| `routes/router.go` | Add `RegisterK8sRoutes(v1, k8sCtrl, jwtMiddleware)` |
| `middleware/casbin.go` | Add K8s cluster management RBAC policies |
| `config/config.go` | Add `Kubernetes` config section (if needed) |
| `frontend/App.tsx` | Add `/kubernetes` routes |
| `layouts/MainLayout.tsx` | Add K8s sidebar section |

---

## Architectural Patterns

### Pattern 1: Cluster Registry (Lazy-Initialized Client Map)

**What:** Thread-safe in-memory registry mapping cluster IDs to `client-go.Clientset` instances.

**When to use:** When managing multiple K8s clusters with varying connectivity.

**Trade-offs:**
- Pros: Lazy initialization saves resources; central access point; easy to add health checks
- Cons: Clientset instances hold connections; need graceful shutdown

```go
// services/cluster_registry.go
type ClusterRegistry struct {
    mu       sync.RWMutex
    clients  map[uint]*clientgo.Clientset
    aesKey   string
}

func (r *ClusterRegistry) GetClientset(clusterID uint) (*clientgo.Clientset, error) {
    r.mu.RLock()
    if cs, ok := r.clients[clusterID]; ok {
        r.mu.RUnlock()
        return cs, nil
    }
    r.mu.RUnlock()

    // Load cluster from DB and decrypt kubeconfig
    cluster, err := r.loadCluster(clusterID)
    if err != nil {
        return nil, err
    }

    restConfig, err := kubeconfigToRestConfig(cluster.Kubeconfig, r.aesKey)
    if err != nil {
        return nil, err
    }

    cs, err := clientgo.NewForConfig(restConfig)
    if err != nil {
        return nil, err
    }

    r.mu.Lock()
    r.clients[clusterID] = cs
    r.mu.Unlock()

    return cs, nil
}

func (r *ClusterRegistry) RemoveClientset(clusterID uint) {
    r.mu.Lock()
    delete(r.clients, clusterID)
    r.mu.Unlock()
}
```

### Pattern 2: Per-Cluster Service Layer

**What:** Stateless services that accept cluster context as parameter.

**When to use:** For workload operations (Pod/Deployment/Service CRUD).

**Trade-offs:**
- Pros: Stateless = easier testing; no shared state between clusters; follows existing service pattern
- Cons: Each call must pass clusterID; slightly more verbose

```go
// services/workload_service.go
type WorkloadService struct {
    registry *ClusterRegistry
}

func (s *WorkloadService) ListPods(clusterID uint, namespace string) ([]corev1.Pod, error) {
    cs, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }
    return cs.CoreV1().Pods(namespace).List(context.Background(), metav1.ListOptions{})
}

func (s *WorkloadService) GetDeployment(clusterID uint, namespace, name string) (*appsv1.Deployment, error) {
    cs, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }
    return cs.AppsV1().Deployments(namespace).Get(context.Background(), name, metav1.GetOptions{})
}

func (s *WorkloadService) UpdateDeployment(clusterID uint, namespace, name string, deployment *appsv1.Deployment) error {
    cs, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }
    _, err = cs.AppsV1().Deployments(namespace).Update(context.Background(), deployment, metav1.UpdateOptions{})
    return err
}
```

### Pattern 3: Encrypted Kubeconfig Storage

**What:** Kubeconfig stored in MySQL as encrypted blob, decrypted at runtime to build RESTConfig.

**When to use:** When clusters are registered via UI (not fixed kubeconfig files).

**Trade-offs:**
- Pros: Reuses existing AES-256-GCM encryption; secrets never stored plaintext; follows credential pattern
- Cons: Decryption on every client initialization; need secure key management

```go
// services/cluster_service.go
func (s *ClusterService) CreateCluster(name string, kubeconfigContent string, userID uint) (*models.K8sCluster, error) {
    // Validate kubeconfig by trying to build RESTConfig
    _, err := kubeconfigToRestConfigFromBytes([]byte(kubeconfigContent))
    if err != nil {
        return nil, fmt.Errorf("invalid kubeconfig: %w", err)
    }

    // Encrypt kubeconfig content (same as SSH credential encryption)
    encrypted, err := crypto.Encrypt([]byte(kubeconfigContent), s.aesKey)
    if err != nil {
        return nil, fmt.Errorf("failed to encrypt kubeconfig: %w", err)
    }

    cluster := &models.K8sCluster{
        Name:      name,
        Kubeconfig: string(encrypted), // Stored encrypted
        UserID:    userID,
        Status:    models.ClusterStatusPending,
    }

    if err := s.db.Create(cluster).Error; err != nil {
        return nil, err
    }
    return cluster, nil
}

// kubeconfigToRestConfigFromBytes builds RESTConfig from kubeconfig bytes
func kubeconfigToRestConfigFromBytes(kubeconfigBytes []byte) (*rest.Config, error) {
    // Write to temp file (clientcmd requires file path)
    tmpFile, err := os.CreateTemp("", "kubeconfig-*.yaml")
    if err != nil {
        return nil, err
    }
    defer os.Remove(tmpFile.Name())

    if _, err := tmpFile.Write(kubeconfigBytes); err != nil {
        return nil, err
    }
    tmpFile.Close()

    return clientcmd.BuildConfigFromFlags("", tmpFile.Name())
}
```

### Pattern 4: Cluster Context Selector (Frontend)

**What:** Global cluster selector component that sets current cluster context in Zustand store.

**When to use:** When users need to switch between clusters frequently.

**Trade-offs:**
- Pros: User always knows which cluster they're operating on; URL can embed clusterID
- Cons: Must pass clusterID in every API call; context loss on refresh (persist to localStorage)

```typescript
// stores/kubernetesStore.ts
interface KubernetesState {
  currentClusterId: number | null;
  clusters: Cluster[];
  setCurrentCluster: (id: number) => void;
  setClusters: (clusters: Cluster[]) => void;
}

export const useKubernetesStore = create<KubernetesState>((set) => ({
  currentClusterId: null,
  clusters: [],
  setCurrentCluster: (id) => set({ currentClusterId: id }),
  setClusters: (clusters) => set({ clusters }),
}));

// Persist to localStorage
useKubernetesStore.subscribe(
  (state) => state.currentClusterId,
  (clusterId) => {
    if (clusterId !== null) {
      localStorage.setItem('k8s_current_cluster', String(clusterId));
    }
  }
);
```

---

## Data Flow

### Cluster Registration Flow

```
[User uploads kubeconfig file]
         ↓
[K8sController.CreateCluster] ─── POST /api/v1/kubernetes/clusters
         ↓
[ClusterService.CreateCluster]
         ↓
[Parse kubeconfig] → [Validate cluster connectivity with client-go]
         ↓
[crypto.Encrypt(kubeconfig_content)] ─── AES-256-GCM
         ↓
[models.K8sCluster{ Name, KubeconfigEncrypted, ... }] → [MySQL]
         ↓
[ClusterRegistry.GetClientset(id)] ─── Instantiation on first use
         ↓
[client-go.Clientset] → [Cache in registry map]
```

### Workload Operation Flow

```
[User selects cluster + namespace in frontend]
         ↓
[Frontend: GET /api/v1/kubernetes/clusters/:id/namespaces/:ns/pods]
         ↓
[K8sController.ListPods] ─── clusterID from URL param
         ↓
[WorkloadService.ListPods(clusterID, namespace)]
         ↓
[ClusterRegistry.GetClientset(clusterID)] ─── Get or create Clientset
         ↓
[cs.CoreV1().Pods(namespace).List(context.Background(), metav1.ListOptions{})]
         ↓
[Transform to response DTO] → [JSON response]
```

### YAML Apply Flow

```
[User edits YAML in Monaco editor]
         ↓
[POST /api/v1/kubernetes/clusters/:id/apply] ─── Body: { yaml: "...", namespace }
         ↓
[K8sController.ApplyYAML]
         ↓
[decode YAML] → [Unstructured object]
         ↓
[Get RESTConfig for cluster via ClusterRegistry]
         ↓
[Dynamic client] → [Create/Update/Delete based on object existence check]
         ↓
[Return operation result {success: bool, message: string}]
```

---

## Scaling Considerations

| Scale | Architecture Adjustments |
|-------|-------------------------|
| 1-5 clusters | Single ClusterRegistry instance, in-memory Clientset cache |
| 5-20 clusters | Add TTL-based Clientset eviction; monitor connection pool |
| 20+ clusters | Consider per-cluster connection pooling; read-only watchers for list views |

### Scaling Priorities

1. **First bottleneck: Clientset memory** — Each Clientset holds cached discovery info. With many clusters, memory grows. **Fix:** Add LRU cache with max entries or TTL-based eviction.
2. **Second bottleneck: API latency** — Cross-cluster queries (e.g., "show pods from all clusters") fan out. **Fix:** Implement async aggregation with timeout.
3. **Third bottleneck: Kubeconfig decryption** — Every client creation decrypts. **Fix:** Cache decrypted RESTConfig with shorter TTL.

---

## Anti-Patterns

### Anti-Pattern 1: Embedding Kubeconfig in JWT or URL

**What people do:** Passing kubeconfig or tokens as JWT claims or URL parameters.

**Why it's wrong:** Tokens in URLs get logged; JWT storage in localStorage is XSS target; kubeconfig contains credentials that should not be exposed to client-side JavaScript.

**Do this instead:** Kubeconfig stored server-side in MySQL (encrypted). Client only receives cluster metadata, not credentials. All K8s API calls proxy through backend.

### Anti-Pattern 2: Single Global Clientset

**What people do:** One `Clientset` shared across all clusters, switching contexts.

**Why it's wrong:** Kubernetes Go client is not thread-safe for config changes; mixing clusters risks cross-cluster data leakage.

**Do this instead:** Per-cluster `Clientset` instances in a registry, isolated by cluster ID.

### Anti-Pattern 3: Storing Plaintext Kubeconfig

**What people do:** Saving kubeconfig as plaintext in database.

**Why it's wrong:** Kubeconfig contains credentials (tokens or client certificates). Database breaches expose all cluster credentials.

**Do this instead:** AES-256-GCM encryption (same as SSH credentials). Master key from environment variable or Vault.

### Anti-Pattern 4: Blocking API on Cluster Health Checks

**What people do:** Pinging every cluster on every page load to check health.

**Why it's wrong:** Clusters may be slow or unreachable; blocks UI rendering.

**Do this instead:** Async health checks with cached status; show "last known" status; refresh in background.

---

## Integration Points

### External Services

| Service | Integration Pattern | Notes |
|---------|---------------------|-------|
| K8s Clusters (External) | client-go via RESTConfig | Each cluster needs kubeconfig with valid credentials |
| Helm (if embedded) | go-helm client | Alternative: proxy to `helm` CLI binary |
| Prometheus (per cluster) | prometheus/client_golang per cluster | Query cluster-specific Prometheus APIs |

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `services` → `models` | Direct function calls | Cluster registry accesses K8sCluster model |
| `controllers` → `services` | Dependency injection | `NewK8sController(clusterSvc, workloadSvc)` |
| `routes` → `controllers` | Gin router registration | `RegisterK8sRoutes(v1, k8sCtrl, jwtMiddleware)` |
| `frontend` → `backend` | REST API + WebSocket | WebSocket for log streaming during pod exec |

### Shared Components to Reuse

| Existing Component | How to Reuse |
|-------------------|--------------|
| `pkg/crypto/aes.go` | `Encrypt`/`Decrypt` for Kubeconfig (same as SSH credentials) |
| `middleware/jwt.go` | Protect K8s routes; user identity propagates to audit logs |
| `middleware/casbin.go` | RBAC for cluster management (admin-only cluster add) |
| `services/*` pattern | Follow same service interface pattern |
| `controllers/*` pattern | Follow same handler signature pattern |

---

## API Design

### Cluster Management

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/api/v1/kubernetes/clusters` | List all registered clusters |
| `POST` | `/api/v1/kubernetes/clusters` | Register new cluster (admin only) |
| `GET` | `/api/v1/kubernetes/clusters/:id` | Get cluster details |
| `PUT` | `/api/v1/kubernetes/clusters/:id` | Update cluster metadata |
| `DELETE` | `/api/v1/kubernetes/clusters/:id` | Remove cluster (admin only) |
| `POST` | `/api/v1/kubernetes/clusters/:id/health` | Trigger health check |
| `GET` | `/api/v1/kubernetes/clusters/:id/health` | Get cached health status |

### Workload Operations

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces` | List namespaces |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/pods` | List pods |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/pods/:pod` | Pod details |
| `DELETE` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/pods/:pod` | Delete pod |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/deployments` | List deployments |
| `PUT` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/deployments/:name` | Update deployment |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/services` | List services |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/configmaps` | List configmaps |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/hpas` | List HPA |
| `PUT` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/hpas/:name` | Update HPA |

### YAML Operations

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `POST` | `/api/v1/kubernetes/clusters/:id/apply` | Apply YAML manifest |
| `POST` | `/api/v1/kubernetes/clusters/:id/validate` | Validate YAML (dry-run) |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/:resource/:name/yaml` | Get resource YAML |

### Helm Operations

| Method | Endpoint | Purpose |
|--------|----------|---------|
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases` | List Helm releases |
| `GET` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases/:name` | Release details |
| `POST` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases` | Install release |
| `PUT` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases/:name` | Upgrade release |
| `DELETE` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases/:name` | Uninstall release |
| `POST` | `/api/v1/kubernetes/clusters/:id/namespaces/:ns/releases/:name/rollback` | Rollback release |

---

## Build Order

```
Phase 1: Data Models & Kubeconfig Storage
  ├── models/k8s_cluster.go
  ├── services/cluster_service.go (Create/List/Get/Update/Delete)
  ├── pkg/kube/client.go (RESTConfig builder)
  ├── services/cluster_registry.go
  └── AutoMigrate in models/init.go

Phase 2: Workload Service Layer
  ├── services/workload_service.go
  │   ├── Namespaces
  │   ├── Pods (List/Get/Delete)
  │   ├── Deployments (List/Get/Update)
  │   ├── Services (List/Get)
  │   ├── ConfigMaps (List/Get)
  │   └── HPA (List/Get/Update)
  └── Unit tests with mocked Clientset

Phase 3: YAML Operations
  ├── services/yaml_service.go (Apply/Dry-run/Validate)
  ├── controllers/k8s_controller.go
  └── routes/k8s.go

Phase 4: Helm Integration (if needed)
  ├── services/helm_service.go
  └── Helm release endpoints

Phase 5: Frontend Integration
  ├── api/kubernetes.ts
  ├── stores/kubernetesStore.ts
  ├── hooks/useKubernetes.ts, useWorkloads.ts
  ├── pages/Kubernetes/clusters/*
  ├── pages/Kubernetes/workloads/*
  ├── components/kubernetes/ClusterSelector.tsx
  ├── components/kubernetes/YamlEditor.tsx
  └── App.tsx + MainLayout.tsx updates
```

---

## Sources

**Confidence Level:** MEDIUM (Web search unavailable due to API errors; architecture based on client-go library patterns and Kubernetes official documentation)

- [client-go Library](https://github.com/kubernetes/client-go) - Official Kubernetes Go client library
- [Kubeconfig Documentation](https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/) - Kubernetes official kubeconfig guide
- [REST Config Creation](https://pkg.go.dev/k8s.io/client-go/tools/clientcmd#NewNonInteractiveDeferredLoadingClientConfig) - client-go config patterns
- [kubectl Context Switching](https://kubernetes.io/docs/reference/kubectl/kubectl/) - Standard kubectl multi-cluster patterns
- [Helm Go Client (helm.sh/helm/v3)](https://helm.sh/docs/) - Helm Go SDK

---

## Gaps to Address

1. **Embedded Helm vs CLI Proxy:** Need to decide between embedding Helm Go client (`helm.sh/helm/v3`) or proxying to a `helm` binary. Embedded is cleaner but adds complexity; CLI proxy is simpler but requires sidecar or binary access.

2. **Watch/Lazy-Load Strategy:** For large clusters with many namespaces/pods, need pagination or server-side filtering. client-go supports `ListOptions` with `Limit` and `Continue` tokens.

3. **Cross-Cluster Search:** When user wants to "find pod X across all clusters," need fan-out pattern with timeout and aggregation.

4. **Cluster Credential Rotation:** Kubeconfigs expire. Need mechanism to update without deleting/re-adding cluster.

5. **Pod Exec/Terminal:** For real terminal inside pods (like `kubectl exec`), need WebSocket proxy similar to SSH execution flow.

---
*Architecture research for: K8s Multi-Cluster Management*
*Researched: 2026-04-27*
