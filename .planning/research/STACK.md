# Stack Research: K8s Multi-Cluster Management

**Domain:** Kubernetes Multi-Cluster Management for Ops Platform
**Researched:** 2026-04-27
**Confidence:** HIGH

---

## Recommended Stack

### Core K8s Client Libraries (Backend Go)

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **k8s.io/client-go** | v0.32.x | K8s API client | Official Kubernetes Go SDK, required for all K8s interactions |
| **k8s.io/client-go/tools/clientcmd** | (included) | Kubeconfig parsing | Built-in client-go package for loading kubeconfig files |
| **helm.sh/helm/v3** | v3.17.x | Helm SDK | Native Go Helm library, replaces `helm` CLI exec approach |

### REST vs Dynamic vs Typed Client Pattern

| Client Type | When to Use | Example |
|-------------|--------------|---------|
| **Typed Client** (Generated ClientSet) | CRUD on known resource types (Pod, Deployment, Service) | `clientset.CoreV1().Pods(namespace).List()` |
| **Dynamic Client** | Unknown or custom resource types, generic operations | `client.Resource(gvr).Namespace(ns).List()` |
| **REST Client** | Low-level HTTP, direct API exploration | `client.Get().AbsPath("/api/v1/namespaces").Do()` |

**Recommendation for SOM-Platform:**
- Use **Typed Client** for Pod/Deployment/Service/ConfigMap/HPA (known resources)
- Use **Dynamic Client** for CRDs and future extensibility
- Create a `ClusterClient` wrapper that holds typed clientset + dynamic client + REST config

### Multi-Cluster Architecture Pattern

```go
// pkg/k8s/cluster_manager.go
type ClusterManager struct {
    clusters map[string]*ClusterConfig  // clusterID -> config
    mu       sync.RWMutex
}

type ClusterConfig struct {
    Name        string
    Kubeconfig  []byte  // stored encrypted in DB
    ClientSet   *kubernetes.Clientset
    DynamicClient *dynamic.DynamicClient
    RestConfig  *rest.Config
    LastSync    time.Time
}

// Multi-cluster client creation from kubeconfig bytes
func (m *ClusterManager) AddCluster(ctx context.Context, id string, kubeconfigBytes []byte) error {
    config, err := clientcmd.RESTConfigFromKubeConfig(kubeconfigBytes)
    if err != nil {
        return fmt.Errorf("invalid kubeconfig: %w", err)
    }

    clientset, err := kubernetes.NewForConfig(config)
    if err != nil {
        return fmt.Errorf("create clientset: %w", err)
    }

    dynClient, err := dynamic.NewForConfig(config)
    if err != nil {
        return fmt.Errorf("create dynamic client: %w", err)
    }

    m.mu.Lock()
    m.clusters[id] = &ClusterConfig{
        Name:           id,
        Kubeconfig:     kubeconfigBytes,
        ClientSet:      clientset,
        DynamicClient:  dynClient,
        RestConfig:     config,
        LastSync:       time.Now(),
    }
    m.mu.Unlock()

    return nil
}
```

---

## Supporting Libraries (Backend)

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| **k8s.io/api** | v0.32.x | K8s API types | Required for typed clients, contains all resource definitions |
| **k8s.io/apimachinery** | v0.32.x | Common utilities | Required dependency, provides runtime utilities |
| **k8s.io/cli-runtime** | (optional) | Generic CLI tools | If needing kubectl-like generic flags/printers |

---

## Frontend K8s Visualization

| Library | Version | Purpose | Why Recommended |
|---------|---------|---------|-----------------|
| **@xyflow/react** | v12.x | Topology/graph visualization | Best React graph library, good for Pod topology diagrams |
| **@ant-design/charts** | v2.x | Charts/graphs | Alibaba ecosystem, matches Ant Design |
| **Ant Design** | v5.x | UI components | Already in stack, has K8s resource list components |

### Topology Visualization Option Comparison

| Library | Pros | Cons | Best For |
|---------|------|------|----------|
| **@xyflow/react** | Mature, good docs, node customization | Larger bundle | Pod topology, service mesh visualization |
| **@ant-design/x6** | Alibaba ecosystem, Ant Design integration | Less React-specific | Network diagrams |
| **react-force-graph** | Simple, lightweight | Limited interaction | Simple dependency graphs |

**Recommendation for SOM-Platform:** Use **@xyflow/react** for workload topology (v1.2 requirement), paired with existing Ant Design tables for resource lists.

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| **kubernetes/client-go via kubectl exec** | Security issues, parsing complexity, missing TTY | helm.sh/helm/v3 SDK |
| **mathexcit/fake-clientset** | Deprecated, not maintained | controllergen or manual test fixtures |
| **k8s.io/kubernetes** | Contains all server binaries, huge bloat | k8s.io/client-go + k8s.io/api |
| **cobra/viper for K8s config** | Overkill for kubeconfig management | clientcmd built-in |

---

## Kubeconfig Storage Pattern

**Security Requirement:** Kubeconfigs contain bearer tokens or certs. Must encrypt at rest.

```go
// Store kubeconfig encrypted (AES-256-GCM like SSH credentials)
type Kubeconfig struct {
    ID           uint
    ClusterID    string
    Encrypted    []byte  // AES-256-GCM encrypted
    IV           []byte
    CreatedAt    time.Time
    UpdatedAt    time.Time
}

// Decrypt only when creating REST config
func (k *Kubeconfig) Decrypt() ([]byte, error) {
    return crypto.AESGCMDecrypt(k.Encrypted, k.IV)
}
```

---

## Helm SDK vs Exec Mode

| Aspect | Helm SDK (Recommended) | Helm Exec |
|--------|----------------------|-----------|
| **Security** | No subprocess, controlled inputs | Command injection risk |
| **Error handling** | Native Go errors | Parse stdout/stderr |
| **Async operations** | Goroutines | Background jobs |
| **Testing** | Unit testable | Requires mocks |
| **Helm plugin support** | Limited | Full support |

**Recommended Helm SDK Usage:**
```go
import "helm.sh/helm/v3/pkg/action"

func InstallRelease(ctx context.Context, client *action.Install, chartPath, releaseName, namespace string) (*release.Release, error) {
    result, err := client.RunWithContext(ctx, &action.InstallOptions{
        ReleaseOptions: action.ReleaseOptions{
            Name:      releaseName,
            Namespace: namespace,
        },
    }, chartPath)
    return result, err
}
```

---

## Installation

```bash
# Backend Go dependencies
go get k8s.io/client-go@v0.32.2
go get k8s.io/api@v0.32.2
go get k8s.io/apimachinery@v0.32.2
go get helm.sh/helm/v3@v3.17.0

# Frontend visualization
npm install @xyflow/react@12.3.6
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|------------------------|
| client-go RESTConfig | kubectl CLI + exec | Only if needing kubectl features not in Go SDK |
| @xyflow/react | @ant-design/x6 | When full Ant Design integration preferred |
| Helm SDK | Helm exec | When Helm plugins required (unlikely) |

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| client-go v0.32.x | K8s 1.29-1.32 | Matches current K8s releases |
| helm.sh/helm/v3 v3.17.x | K8s 1.29+ | Helm 3.17 supports K8s 1.32 |
| @xyflow/react v12.x | React 19, React 18 | Works with Vite 6 |
| Go 1.25 | client-go | Already using Go 1.25 |

---

## Sources

- **client-go** — [kubernetes/client-go](https://github.com/kubernetes/client-go) — HIGH confidence
- **helm SDK** — [helm/helm](https://github.com/helm/helm) — HIGH confidence
- **@xyflow/react** — [xyflow/react](https://github.com/xyflow/react) — HIGH confidence
- **Kubeconfig loading** — [client-go/tools/clientcmd](https://pkg.go.dev/k8s.io/client-go/tools/clientcmd) — HIGH confidence

---

*Stack research for: K8s multi-cluster management v1.2*
*Researched: 2026-04-27*
