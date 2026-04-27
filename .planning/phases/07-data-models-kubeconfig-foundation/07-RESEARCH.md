# Phase 7: Data Models + Kubeconfig Foundation - Research

**Researched:** 2026-04-27
**Domain:** Kubernetes Cluster Management - Kubeconfig Parsing, Encryption, Multi-Cluster Registry
**Confidence:** HIGH

## Summary

Phase 7 establishes the K8s cluster接入层 (cluster access layer) with data models for cluster metadata, encrypted kubeconfig storage, and a ClusterRegistry for managing multiple Kubernetes clusters. The phase delivers the foundation that Phase 8+ will build upon for workload operations.

**Primary recommendation:** Use `client-go/tools/clientcmd` for kubeconfig parsing (built-in, well-maintained), store encrypted kubeconfig using existing AES-256-GCM infrastructure, and implement ClusterRegistry as a thread-safe in-memory map of clusterID to `*kubernetes.Clientset`.

**Phase requirement IDs (from upstream):** CLUSTER-01, CLUSTER-02, CLUSTER-03, CLUSTER-04, CLUSTER-05, SEC-01, SEC-02

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Parse kubeconfig file, extract clusters/users/contexts key fields into DB
- **D-02:** All contexts in kubeconfig imported as independent cluster records
- **D-03:** Sensitive fields (certificate-authority-data, client-certificate-data, client-key-data) encrypted with AES-256-GCM
- **D-04:** Users paste kubeconfig content (not file upload)
- **D-05:** Use ClusterRegistry pattern for multi-cluster Clientset management
- **D-06:** Each K8s page maintains its own local state for currently selected cluster
- **D-07:** Cluster selector dropdown at top of K8s pages (show cluster name + labels)
- **D-08:** Test API Server connectivity immediately when adding cluster
- **D-09:** Allow save even if test fails, mark as "offline" status
- **D-10:** User can re-trigger connectivity test anytime
- **D-11:** Casbin RBAC controls cluster resource visibility (SEC-02)

### Claude's Discretion

- Database table index design
- API route structure (CRUD endpoints)
- Test timeout and retry strategy
- Offline status frontend display (gray tag vs red warning)

### Deferred Ideas (OUT OF SCOPE)

None - discussion stayed within phase scope.

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| k8s.io/client-go | v0.32.x | K8s API client | Official Kubernetes Go SDK, required for all K8s interactions |
| k8s.io/client-go/tools/clientcmd | (included) | Kubeconfig parsing | Built-in client-go package for loading kubeconfig files |
| k8s.io/api | v0.32.x | K8s API types | Required for typed clients, contains all resource definitions |
| k8s.io/apimachinery | v0.32.x | Common utilities | Required dependency, provides runtime utilities |
| kubernetes/clientset | (from client-go) | Typed clientset | Generated clients for Pod/Deployment/Service/ConfigMap/HPA |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| GORM v2 | latest | ORM | Already in project - used for K8sCluster model |
| go-redis/v9 | latest | Redis client | Only if caching cluster status |

### Existing Patterns to Reuse
| Pattern | Location | How to Reuse |
|---------|---------|--------------|
| AES-256-GCM encryption | `pkg/crypto/aes.go` | Encrypt/decrypt kubeconfig content |
| Service layer | `services/credential_svc.go` | Follow same CRUD + encryption pattern |
| Model with soft delete | `models/credential.go` | `DeletedAt gorm.DeletedAt`, `json:"-"` for sensitive fields |
| API response format | `pkg/response/response.go` | `{code, message, data}` |
| GORM model style | `models/host.go` | TableName(), Response struct, ToResponse() |

**Installation:**
```bash
go get k8s.io/client-go@v0.32.2
go get k8s.io/api@v0.32.2
go get k8s.io/apimachinery@v0.32.2
```

---

## Architecture Patterns

### Recommended Project Structure

```
backend/
├── models/
│   ├── k8s_cluster.go           # K8sCluster model (name, labels, encrypted kubeconfig, status)
│   └── init.go                   # Add &K8sCluster{} to AutoMigrate
├── services/
│   ├── cluster_registry.go       # Thread-safe Clientset cache (singleton)
│   ├── cluster_service.go        # Cluster CRUD + health check + encryption
│   └── kubeconfig_parser.go      # Parse kubeconfig, extract clusters/contexts
├── controllers/
│   └── k8s_controller.go        # HTTP handlers for cluster management
├── routes/
│   ├── k8s.go                    # Route registration
│   └── router.go                 # Add RegisterK8sRoutes in Setup()
└── pkg/
    └── kube/
        └── client.go             # RESTConfig builder from kubeconfig bytes

frontend/src/
├── pages/Kubernetes/
│   ├── clusters/
│   │   ├── ClusterListPage.tsx   # Cluster list with status
│   │   └── ClusterForm.tsx      # Add cluster (paste kubeconfig)
│   └── index.tsx                 # Redirect or cluster selector
├── components/kubernetes/
│   └── ClusterSelector.tsx       # Dropdown for cluster selection
├── stores/
│   └── kubernetesStore.ts        # Zustand store for selected cluster
├── api/
│   └── kubernetes.ts             # API client
└── hooks/
    └── useKubernetes.ts          # useQuery for cluster list
```

### Pattern 1: Kubeconfig Parsing

**What:** Parse user-pasted kubeconfig YAML content, extract all contexts as separate cluster records.

**When to use:** When user pastes kubeconfig content via UI.

**Example (from client-go):**
```go
// pkg/kube/client.go
import (
    "k8s.io/client-go/tools/clientcmd"
    "k8s.io/client-go/tools/clientcmd/api"
)

// ParseKubeconfig parses kubeconfig YAML content and returns all contexts
func ParseKubeconfig(kubeconfigContent string) ([]*ClusterRecord, error) {
    config, err := clientcmd.Load([]byte(kubeconfigContent))
    if err != nil {
        return nil, fmt.Errorf("failed to parse kubeconfig: %w", err)
    }

    var clusters []*ClusterRecord
    for ctxName, ctx := range config.Contexts {
        authInfo := config.AuthInfos[ctx.AuthInfo]
        cluster := config.Clusters[ctx.Cluster]

        clusters = append(clusters, &ClusterRecord{
            ContextName:      ctxName,
            ClusterName:      ctx.Cluster,
            Server:           cluster.Server,
            CertificateData:  cluster.CertificateAuthorityData,
            ClientCertData:   authInfo.ClientCertificateData,
            ClientKeyData:    authInfo.ClientKeyData,
            Token:            authInfo.Token,
        })
    }
    return clusters, nil
}

// BuildRESTConfig creates rest.Config from kubeconfig bytes
func BuildRESTConfig(kubeconfigBytes []byte) (*rest.Config, error) {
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

### Pattern 2: Encrypted Kubeconfig Storage

**What:** Kubeconfig content encrypted with AES-256-GCM before MySQL storage, decrypted only when building client-go RESTConfig.

**When to use:** When storing kubeconfig in database (SEC-01 requirement).

**Example (from existing crypto pattern):**
```go
// models/k8s_cluster.go
type K8sCluster struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Name      string         `gorm:"type:varchar(100);not null;index" json:"name"`
    Labels    StringArray    `gorm:"type:json" json:"labels"`
    Server    string         `gorm:"type:varchar(255)" json:"server"` // Extracted from kubeconfig
    Status    ClusterStatus  `gorm:"type:varchar(20);default:'pending'" json:"status"`
    Kubeconfig string        `gorm:"type:text;not null" json:"-"` // Encrypted, NEVER exposed
    CreatedBy uint           `json:"createdBy"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type ClusterStatus string
const (
    ClusterStatusOnline  ClusterStatus = "online"
    ClusterStatusOffline ClusterStatus = "offline"
    ClusterStatusPending ClusterStatus = "pending"
)

// services/cluster_service.go
func (s *ClusterService) CreateCluster(name, kubeconfigContent string, labels []string) (*models.K8sCluster, error) {
    // Encrypt kubeconfig content (same pattern as credential_svc.go)
    encrypted, err := crypto.Encrypt([]byte(kubeconfigContent), s.aesKey)
    if err != nil {
        return nil, fmt.Errorf("failed to encrypt kubeconfig: %w", err)
    }

    cluster := &models.K8sCluster{
        Name:       name,
        Labels:     labels,
        Kubeconfig: string(encrypted),
        Status:     models.ClusterStatusPending,
        CreatedBy:  s.currentUserID,
    }

    if err := s.db.Create(cluster).Error; err != nil {
        return nil, err
    }
    return cluster, nil
}
```

### Pattern 3: ClusterRegistry (Multi-Cluster Clientset Management)

**What:** Thread-safe in-memory registry mapping clusterID to instantiated `*kubernetes.Clientset`.

**When to use:** When managing multiple K8s clusters (D-05 decision).

**Example:**
```go
// services/cluster_registry.go
type ClusterRegistry struct {
    mu      sync.RWMutex
    clients map[uint]*kubernetes.Clientset
    db      *gorm.DB
    aesKey  string
}

func NewClusterRegistry(db *gorm.DB, aesKey string) *ClusterRegistry {
    return &ClusterRegistry{
        clients: make(map[uint]*kubernetes.Clientset),
        db:      db,
        aesKey:  aesKey,
    }
}

func (r *ClusterRegistry) GetClientset(clusterID uint) (*kubernetes.Clientset, error) {
    r.mu.RLock()
    if cs, ok := r.clients[clusterID]; ok {
        r.mu.RUnlock()
        return cs, nil
    }
    r.mu.RUnlock()

    // Load cluster from DB, decrypt kubeconfig, build clientset
    var cluster models.K8sCluster
    if err := r.db.First(&cluster, clusterID).Error; err != nil {
        return nil, err
    }

    decrypted, err := crypto.Decrypt([]byte(cluster.Kubeconfig), r.aesKey)
    if err != nil {
        return nil, fmt.Errorf("decrypt kubeconfig: %w", err)
    }

    restConfig, err := kubeconfigToRestConfig(decrypted)
    if err != nil {
        return nil, fmt.Errorf("build REST config: %w", err)
    }

    cs, err := kubernetes.NewForConfig(restConfig)
    if err != nil {
        return nil, fmt.Errorf("create clientset: %w", err)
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

### Pattern 4: Cluster Connectivity Test

**What:** Test API Server reachability when adding cluster, allow save even if test fails (D-08, D-09).

**Example:**
```go
// services/cluster_service.go
func (s *ClusterService) TestConnectivity(clusterID uint) (*HealthResult, error) {
    cs, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return &HealthResult{Status: "offline", Error: err.Error()}, nil
    }

    // Try to get cluster info (lightweight API call)
    _, err = cs.DiscoveryV1().ServerVersion()
    if err != nil {
        // Update status to offline
        s.db.Model(&models.K8sCluster{}).Where("id = ?", clusterID).
            Update("status", models.ClusterStatusOffline)
        return &HealthResult{Status: "offline", Error: err.Error()}, nil
    }

    // Update status to online
    s.db.Model(&models.K8sCluster{}).Where("id = ?", clusterID).
        Update("status", models.ClusterStatusOnline)
    return &HealthResult{Status: "online"}, nil
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Kubeconfig parsing | Custom YAML parser | `client-go/tools/clientcmd` | Handles all kubeconfig variants (token, cert, exec) correctly |
| Clientset creation | Raw HTTP client | `kubernetes.NewForConfig` | Handles auth, TLS, timeouts properly |
| Multi-cluster management | Global client with context switching | ClusterRegistry pattern | client-go Clientset is not thread-safe for config changes |
| Encrypted storage | Custom cipher | `pkg/crypto/aes.go` (AES-256-GCM) | Already implemented, tested, consistent with credential storage |

**Key insight:** Kubernetes client-go is the authoritative SDK. Custom implementations will diverge from K8s behavior (auth plugin system, TLS negotiation, retry logic).

---

## Runtime State Inventory

> This is a new-data-phase, not a rename/refactor. No runtime state inventory required. All K8s clusters are newly registered in this phase.

---

## Common Pitfalls

### Pitfall 1: Storing Kubeconfig as Plaintext

**What goes wrong:** Kubeconfig contains sensitive credentials (tokens, client certificates, client keys). Database breach exposes all clusters.

**Why it happens:** Developer prioritizes simplicity over security, or assumes database is secure.

**How to avoid:** Always encrypt kubeconfig content using AES-256-GCM (same as SSH credentials). The `Secret` field in the model must have `json:"-"` tag.

**Warning signs:** Kubeconfig or tokens appearing in logs, error messages, or API responses.

### Pitfall 2: Blocking API on Cluster Health Checks

**What goes wrong:** Frontend times out waiting for cluster list if any cluster is unreachable.

**Why it happens:** Synchronous health check on every cluster list request.

**How to avoid:** Use cached status (`status` field in DB), refresh health asynchronously in background. Return "last known" status immediately.

### Pitfall 3: Mixing Cluster Configs in Single Clientset

**What goes wrong:** Data leakage between clusters, race conditions on config changes.

**Why it happens:** Reusing single Clientset instance, switching contexts.

**How to avoid:** Per-cluster Clientset instances in ClusterRegistry, isolated by cluster ID. Never share Clientset instances.

### Pitfall 4: Not Validating Kubeconfig Before Storing

**What goes wrong:** Invalid kubeconfig saved to DB, impossible to use later.

**Why it happens:** Skipping validation step to save time.

**How to avoid:** Before encrypting and storing, attempt to build RESTConfig from kubeconfig bytes. If it fails, return validation error to user.

---

## Code Examples

### Kubeconfig Import (Multiple Contexts)

```go
// User pastes kubeconfig with 3 contexts (dev, staging, prod)
// Each context becomes independent cluster record

// Input: kubeconfig with contexts: dev-cluster, staging-cluster, prod-cluster
// Output: 3 K8sCluster records with names derived from context names
```

### API Response Pattern (Following Existing)

```go
// GET /api/v1/kubernetes/clusters
// Response:
{
    "code": 0,
    "message": "success",
    "data": {
        "items": [
            {
                "id": 1,
                "name": "生产集群",
                "labels": ["env=prod", "region=us-east"],
                "server": "https://api.production.example.com",
                "status": "online",
                "createdAt": "2026-04-27T10:00:00Z"
            }
        ],
        "total": 1
    }
}
```

### Frontend Cluster Selector (Per-Page Local State)

```typescript
// In each K8s page component
const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);

// Cluster selector dropdown at page top
<Select
  value={selectedClusterId}
  onChange={setSelectedClusterId}
  placeholder="选择集群"
>
  {clusters.map(c => (
    <Select.Option key={c.id} value={c.id}>
      {c.name} - {c.labels.join(', ')}
    </Select.Option>
  ))}
</Select>
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| kubeconfig file upload | User pastes kubeconfig content | Phase 7 D-04 | Simpler UX, no file handling |
| Global kubectl config context | Per-cluster ClusterRegistry | Phase 7 D-05 | Isolation, thread-safety |
| Cached health status | Status field in DB + async refresh | Phase 7 D-09 | Fast list, eventual consistency |

**Deprecated/outdated:**
- None for this phase

---

## Open Questions

1. **Context naming convention**
   - What we know: Each kubeconfig context becomes a cluster record
   - What's unclear: Should context name be used directly as cluster name, or user must provide display name?
   - Recommendation: User provides display name (cluster display name), context name stored as reference

2. **Test timeout value**
   - What we know: Connectivity test should have timeout
   - What's unclear: 5s, 10s, 30s? What is appropriate for internal clusters?
   - Recommendation: 10 second timeout, configurable via config.yaml

3. **Offline status frontend display**
   - What we know: Offline clusters should look different
   - What's unclear: Gray tag vs red warning vs yellow warning?
   - Recommendation: Gray "离线" tag for offline, consistent with existing status tags in project

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies beyond existing project infrastructure)

This phase builds on existing:
- Go backend with GORM/MySQL (already available)
- AES-256-GCM crypto (pkg/crypto/aes.go already exists)
- client-go will be added as dependency

No external tools, services, or CLIs required beyond Go module dependencies.

---

## Validation Architecture

> Skipped: `nyquist_validation` is explicitly set to `false` in `.planning/config.json`

---

## Sources

### Primary (HIGH confidence)
- [kubernetes/client-go](https://github.com/kubernetes/client-go) - Official Kubernetes Go SDK
- [client-go/tools/clientcmd](https://pkg.go.dev/k8s.io/client-go/tools/clientcmd) - Kubeconfig parsing (built-in)
- [kubernetes.NewForConfig](https://pkg.go.dev/k8s.io/client-go/kubernetes#NewForConfig) - Clientset creation
- `pkg/crypto/aes.go` - AES-256-GCM encryption (existing project code)
- `models/credential.go` - Model pattern with encryption (existing project code)
- `services/credential_svc.go` - Service layer pattern (existing project code)

### Secondary (MEDIUM confidence)
- `.planning/research/ARCHITECTURE.md` - ClusterRegistry pattern documented
- `.planning/research/STACK.md` - client-go version recommendations

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - client-go is official SDK, versions verified
- Architecture: HIGH - based on client-go official patterns and existing project conventions
- Pitfalls: HIGH - well-documented Kubernetes client-go pitfalls

**Research date:** 2026-04-27
**Valid until:** 2026-05-27 (30 days - client-go API stable)

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLUSTER-01 | Add K8s cluster via kubeconfig | `ParseKubeconfig` function extracts contexts, `BuildRESTConfig` validates, `ClusterService.CreateCluster` stores encrypted |
| CLUSTER-02 | Set cluster name and labels | `K8sCluster` model has `Name` and `Labels` fields |
| CLUSTER-03 | Test cluster connectivity | `ClusterService.TestConnectivity` uses `cs.DiscoveryV1().ServerVersion()` |
| CLUSTER-04 | View cluster list, switch clusters | `ClusterService.ListClusters` returns all clusters, frontend `ClusterSelector` component |
| CLUSTER-05 | Delete cluster | `ClusterService.DeleteCluster` soft-deletes via `DeletedAt` |
| SEC-01 | AES-256-GCM encryption | `crypto.Encrypt/Decrypt` used in service layer, `json:"-"` tag on Kubeconfig field |
| SEC-02 | Casbin RBAC for visibility | Existing casbin middleware protects routes, cluster resources need policies added |
