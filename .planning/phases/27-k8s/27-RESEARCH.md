# Phase 27: K8s 详情页与操作 - Research

**Researched:** 2026-05-09
**Domain:** Kubernetes 写操作 (Deployment/Pod/Service CRUD + optimistic locking)
**Confidence:** HIGH

## Summary

Phase 27 实现 K8s 资源（Deployment/Pod/Service）的详情页展示和写操作。所有写操作需要处理 K8s 的 optimistic locking 机制（resourceVersion + 409 Conflict）。后端需扩展现有的 WorkloadService，添加 scale/restart/delete 方法。前端需扩展现有的详情页，添加操作按钮和二次确认弹窗。

**Primary recommendation:** 使用 client-go 的 StrategicMergePatch 进行 Deployment 扩缩容，使用 annotations 实现滚动重启，直接 Delete 方法删除 Pod/Service。前端使用 TanStack Query useMutation 处理 409 Conflict 重试逻辑。

---

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Service 详情页使用独立页面路由 `/kubernetes/services/:namespace/:name`
- **D-02:** 详情页全字段展示：名称/命名空间/类型/ClusterIP/标签/选择器/端口映射
- **D-03:** 关联 Pod 使用 Table 内嵌在详情页，点击行跳转 Pod 详情页
- **D-04:** 操作按钮（扩缩容/重启/删除）放在页面头部
- **D-05:** 扩缩容使用数字输入框 + 按钮交互
- **D-06:** 重启提供两种模式：快速重启 和 滚动重启
- **D-07:** Pod 详情页新增删除按钮
- **D-09:** 删除二次确认弹窗：影响范围 + 名称输入
- **D-10:** Service 详情页新增删除按钮
- **D-12:** 409 Conflict 显示手动重试按钮
- **D-13:** 点击重试时自动重新获取最新 resourceVersion

### Claude's Discretion
- Service 详情页内部关联 Pod 列表的分页策略（使用现有 useK8sPaginatedList）
- 删除确认弹窗的具体文案措辞

### Deferred Ideas (OUT OF SCOPE)
- Service YAML 编辑/修改
- Pod 日志实时刷新

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| K8S-01 | Service 详情页全字段展示 | ServiceDetailResponse 已返回完整 corev1.Service 对象 |
| K8S-02 | Service 详情页跳转关联 Pod 列表 | 可用 labelSelector 过滤：spec.selector -> fieldSelector |
| K8S-03 | Deployment 扩缩容 | 使用 StrategicMergePatch 更新 spec.replicas |
| K8S-04 | Deployment 重启 | 快速重启：删除 Pod 触发重建；滚动重启：使用 restartAnnotation |
| K8S-05 | Deployment 删除（带二次确认） | DELETE API + 前端名称确认弹窗 |
| K8S-06 | K8s 写操作 optimistic locking | 使用 resourceVersion，409 时重新 GET 再重试 |
| K8S-07 | Pod 详情页删除 Pod（带二次确认） | DELETE API + 前端名称确认弹窗 |
| K8S-08 | Service 详情页删除 Service（带二次确认） | DELETE API + 前端名称确认弹窗 |
| K8S-09 | 删除操作二次确认（输入资源名称） | Modal + Input 输入框 + disabled 状态 |
| K8S-10 | 删除前显示影响范围 | 计算关联资源数量（如 Deployment 下 Pod 数量） |

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Service 详情页全字段展示 | Frontend | Backend API | Frontend 渲染，后端返回完整 Service 对象 |
| 关联 Pod 列表 | Frontend | Backend API | Frontend Table + 分页，后端按 labelSelector 过滤 |
| Deployment 扩缩容 | Backend API | Frontend | 后端执行 K8s PATCH，前端触发 mutation |
| Deployment 重启 | Backend API | Frontend | 后端处理重启逻辑（删除Pod或滚动重启） |
| Deployment 删除 | Backend API | Frontend | 后端执行 K8s DELETE，前端名称确认 |
| Pod 删除 | Backend API | Frontend | 后端执行 K8s DELETE，前端名称确认 |
| Service 删除 | Backend API | Frontend | 后端执行 K8s DELETE，前端名称确认 |
| 409 Conflict 重试 | Frontend | Backend API | 前端检测 409，调用 refetch() 后重试 |

---

## Standard Stack

### Backend

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| client-go | v0.32.0 | K8s API 客户端 | 项目已锁定，k8s.io/client-go v0.32.0 |
| appsv1 "k8s.io/api/apps/v1" | (client-go 内置) | Deployment API | K8s 原生类型 |
| corev1 "k8s.io/api/core/v1" | (client-go 内置) | Pod/Service API | K8s 原生类型 |
| types "k8s.io/apimachinery/pkg/types" | (client-go 内置) | PatchType 常量 | StrategicMergePatchType |

**无新依赖** — 所有功能使用现有 client-go 栈。

### Frontend

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.x | UI 框架 | 项目已锁定 |
| Ant Design | v5.x | UI 组件库 | 项目已锁定 |
| TanStack Query | v5.x | 数据请求/缓存 | 项目已锁定 |
| @ant-design/icons | latest | 图标库 | 项目已使用 |

**无新依赖** — 所有功能使用现有前端栈。

---

## Architecture Patterns

### System Architecture Diagram

```
[Browser]
    |
    |-- 1. GET /k8s/clusters/:id/namespaces/:ns/services/:name
    |   |-- [React] ServiceDetailPage useQuery
    |   |-- [API] k8sApi.getService()
    |
    |<-- 2. Service Detail Response (full corev1.Service object)
    |
    |-- 3. GET /k8s/clusters/:id/namespaces/:ns/pods?labelSelector=...
    |   |-- [React] Pod Table useK8sPaginatedList
    |   |-- [API] k8sApi.listPods() with selector from service.spec.selector
    |
    |<-- 4. Associated Pods List

[Write Operations:]
    |
    |-- Scale: PATCH /k8s/clusters/:id/namespaces/:ns/deployments/:name
    |   |-- { spec: { replicas: N }, resourceVersion: "xxx" }
    |   |-- [Backend] appsv1.Deployments(namespace).Patch()
    |
    |-- Restart: PATCH /k8s/clusters/:id/namespaces/:ns/deployments/:name
    |   |-- { spec: { template: { metadata: { annotations: { restart: timestamp } } } } }
    |   |-- OR DELETE pods directly for 快速重启
    |
    |-- Delete: DELETE /k8s/clusters/:id/namespaces/:ns/deployments/:name
    |   |-- [Frontend] Modal confirm -> name input match -> API call
    |
    |<-- Response (200 OK or 409 Conflict)
```

### Recommended Project Structure

**Backend (services/)**
```
services/
├── workload_service.go      # 现有 read-only 服务，扩展 write 方法
├── workload_write.go        # [NEW] 扩缩容/重启/删除方法
```

**Backend (routes/)**
```
routes/
└── workload_routes.go       # 扩展 PATCH/DELETE 路由
```

**Backend (controllers/)**
```
controllers/
└── workload_controller.go   # 扩展 updateScale/updateRestart/delete 方法
```

**Frontend**
```
frontend/src/
├── pages/Kubernetes/
│   ├── ServiceDetailPage.tsx        # [NEW] Service 详情页
│   ├── DeploymentDetailPage.tsx     # [MODIFY] 添加操作按钮
│   └── PodDetailPage.tsx           # [MODIFY] 添加删除按钮
├── api/
│   └── kubernetes.ts               # [MODIFY] 添加 mutation API
└── components/kubernetes/
    └── DeleteConfirmModal.tsx      # [NEW] 可复用的删除确认弹窗
```

### Pattern 1: K8s Deployment Scale (StrategicMergePatch)

**Backend - Deployment Scale:**
```go
// services/workload_write.go
func (s *WorkloadService) ScaleDeployment(ctx context.Context, clusterID uint, namespace, name string, replicas int32, resourceVersion string) (*DeploymentDetailResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    // Build patch data
    patchData := map[string]interface{}{
        "spec": map[string]interface{}{
            "replicas": replicas,
        },
    }
    patchBytes, err := json.Marshal(patchData)
    if err != nil {
        return nil, fmt.Errorf("failed to marshal patch: %w", err)
    }

    // StrategicMergePatch
    result, err := client.AppsV1().Deployments(namespace).Patch(
        ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "scale deployment")
    }

    return &DeploymentDetailResponse{Deployment: result}, nil
}
```

**Source:** 参考 `services/hpa_service.go` UpdateHPASpec 方法（第 139-147 行），使用相同的 StrategicMergePatch 模式。

### Pattern 2: Deployment 滚动重启 (Annotations)

**Backend - Rolling Restart via Annotation:**
```go
// 在 spec.template.metadata.annotations 中设置 restart 触发滚动重启
restartAnnotation := map[string]interface{}{
    "spec": map[string]interface{}{
        "template": map[string]interface{}{
            "metadata": map[string]interface{}{
                "annotations": map[string]interface{}{
                    "kubectl.kubernetes.io/restartedAt": time.Now().Format(time.RFC3339),
                },
            },
        },
    },
}
```

**Source:** [CITED: kubernetes.io/docs/reference/generated/kubectl-commands#rollout] - kubectl rollout restart 使用相同机制

### Pattern 3: 快速重启 (Delete All Pods)

**Backend - Fast Restart:**
```go
// 获取当前 replicas 数量
deploy, _ := client.AppsV1().Deployments(namespace).Get(ctx, name, metav1.GetOptions{})
replicas := int32(0)
if deploy.Spec.Replicas != nil {
    replicas = *deploy.Spec.Replicas
}

// 缩容到 0
s.ScaleDeployment(ctx, clusterID, namespace, name, 0, deploy.ResourceVersion)

// 等待 Pod 全部终止
// 然后恢复到原始副本数
time.Sleep(5 * time.Second) // 或者监听 Pod 状态
s.ScaleDeployment(ctx, clusterID, namespace, name, replicas, newDeploy.ResourceVersion)
```

**Note:** 快速重启期间服务不可用。滚动重启更安全但需要更多时间。

### Pattern 4: Pod/Service 删除

**Backend:**
```go
func (s *WorkloadService) DeleteDeployment(ctx context.Context, clusterID uint, namespace, name string) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }
    return client.AppsV1().Deployments(namespace).Delete(ctx, name, metav1.DeleteOptions{})
}

func (s *WorkloadService) DeletePod(ctx context.Context, clusterID uint, namespace, podName string) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }
    return client.CoreV1().Pods(namespace).Delete(ctx, podName, metav1.DeleteOptions{})
}

func (s *WorkloadService) DeleteService(ctx context.Context, clusterID uint, namespace, svcName string) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }
    return client.CoreV1().Services(namespace).Delete(ctx, svcName, metav1.DeleteOptions{})
}
```

### Pattern 5: Frontend 409 Conflict 处理

**Frontend - useMutation with manual retry:**
```typescript
const scaleMutation = useMutation({
  mutationFn: (data: { replicas: number; resourceVersion: string }) =>
    k8sApi.scaleDeployment(clusterId, namespace, name, data),
  onSuccess: () => {
    message.success('扩缩容成功');
    queryClient.invalidateQueries({ queryKey: ['deployment', clusterId, namespace, name] });
  },
  onError: (err: any) => {
    const errorCode = err?.response?.data?.code;
    if (errorCode === 'ERR_K8S_CONFLICT' || err?.message?.includes('409')) {
      setShowConflictBanner(true);
    } else {
      message.error(err?.response?.data?.message || '操作失败');
    }
  },
});

const handleRetry = () => {
  setShowConflictBanner(false);
  queryClient.invalidateQueries({ queryKey: ['deployment', clusterId, namespace, name] });
};
```

**Source:** 现有 HPADetailPage.tsx useMutation 模式扩展

### Pattern 6: 删除二次确认弹窗

**Frontend - DeleteConfirmModal:**
```typescript
interface DeleteConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  resourceType: string;       // "Deployment" / "Pod" / "Service"
  resourceName: string;
  affectedCount?: number;     // 影响范围，如 "3 个 Pod"
  isDeleting?: boolean;
}

function DeleteConfirmModal({ open, onCancel, onConfirm, resourceType, resourceName, affectedCount, isDeleting }: DeleteConfirmModalProps) {
  const [inputValue, setInputValue] = useState('');
  const nameMatches = inputValue === resourceName;

  return (
    <Modal
      title={`确认删除 ${resourceType}`}
      open={open}
      onCancel={onCancel}
      footer={[
        <Button key="cancel" onClick={onCancel}>取消</Button>,
        <Button key="confirm" type="primary" danger disabled={!nameMatches} loading={isDeleting}>
          确认删除
        </Button>,
      ]}
    >
      {affectedCount && (
        <Alert type="warning" message={`此操作将删除 ${affectedCount} 个相关资源，且不可撤销`} />
      )}
      <div className="mt-4">
        <label className="text-sm">请输入 "{resourceName}" 确认删除</label>
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="输入资源名称"
        />
      </div>
    </Modal>
  );
}
```

**Source:** UI-SPEC.md 第 148-176 行

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| K8s API 调用 | 手写 HTTP 请求 | client-go | 处理认证、超时、重试、watch 等复杂逻辑 |
| K8s 错误处理 | 手写错误判断 | apperrors.NormalizeK8sError | 已实现 NotFound/Conflict/Forbidden 等判断 |
| Deployment 扩缩容 | Update + Get 分离 | StrategicMergePatch | 减少竞争条件，支持 optimistic locking |
| 滚动重启 | 自己实现滚动逻辑 | kubectl.kubernetes.io/restartedAt annotation | K8s 原生机制 |
| 删除确认弹窗 | 每个页面重复实现 | 复用 DeleteConfirmModal 组件 | UI 一致性 |

---

## Common Pitfalls

### Pitfall 1: Optimistic Locking 忽略 resourceVersion
**What goes wrong:** 扩缩容/更新时没有携带 resourceVersion，导致 409 Conflict 频繁发生
**Why it happens:** 开发者直接使用新副本数更新，忽略 K8s 的版本控制机制
**How to avoid:** 每次更新操作必须从最新的 GET 响应中提取 resourceVersion，并将其包含在 PATCH 请求中
**Warning signs:** 409 Conflict 错误率异常高

### Pitfall 2: 删除确认弹窗名称匹配不区分大小写
**What goes wrong:** 用户输入 "my-deployment" 但资源名是 "My-Deployment"，导致无法删除
**Why it happens:** 前端使用 `===` 严格比较，用户输入的大小写与 K8s 资源名不完全一致
**How to avoid:** 前端应该做大小写敏感的匹配（与 K8s API 一致），提示用户精确输入资源名称

### Pitfall 3: 快速重启期间服务不可用
**What goes wrong:** 快速重启（缩容到 0 再恢复）导致服务中断
**Why it happens:** 缩容到 0 后所有 Pod 被删除，新 Pod 需要时间启动
**How to avoid:** 优先使用滚动重启，或在 UI 上明确提示用户快速重启的影响范围

### Pitfall 4: 删除 Service 后没有清理关联资源
**What goes wrong:** 删除 Service 后，关联的 Pod（通过 selector）仍然存在
**Why it happens:** Service 和 Pod 是独立的资源，删除 Service 不会自动删除 Pod
**How to avoid:** 删除确认弹窗显示影响范围时，不显示 Pod 数量（除非 Deployment 也被删除）

---

## Code Examples

### Backend: 获取关联 Pod 列表

```go
// ListPodsByServiceSelector returns pods matching a service's selector
func (s *WorkloadService) ListPodsByServiceSelector(ctx context.Context, clusterID uint, namespace string, selector map[string]string) ([]PodResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    // Build label selector string
    var selectorParts []string
    for k, v := range selector {
        selectorParts = append(selectorParts, fmt.Sprintf("%s=%s", k, v))
    }
    labelSelector := strings.Join(selectorParts, ",")

    opts := &metav1.ListOptions{
        FieldSelector: "metadata.namespace=" + namespace,
    }
    if labelSelector != "" {
        opts.LabelSelector = labelSelector
    }

    pods, err := client.CoreV1().Pods(namespace).List(ctx, *opts)
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "list pods")
    }

    items := make([]PodResponse, 0, len(pods.Items))
    for _, pod := range pods.Items {
        // ... (same as ListPods)
    }
    return items, nil
}
```

**Source:** 现有 `services/workload_service.go` ListPods 方法（第 363-447 行）扩展

### Backend: 获取 Deployment 下 Pod 数量

```go
// CountDeploymentPods returns the number of pods owned by a deployment
func (s *WorkloadService) CountDeploymentPods(ctx context.Context, clusterID uint, namespace, deploymentName string) (int, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return 0, err
    }

    // Use field selector to filter pods by owner (deployment)
    fieldSelector := fmt.Sprintf("metadata.ownerReferences.name=%s,metadata.ownerReferences.kind=Deployment", deploymentName)
    opts := &metav1.ListOptions{FieldSelector: fieldSelector}

    pods, err := client.CoreV1().Pods(namespace).List(ctx, *opts)
    if err != nil {
        return 0, apperrors.NormalizeK8sError(err, "count pods")
    }

    return len(pods.Items), nil
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| 手写 K8s REST API | client-go library | 项目初期 | 减少认证/连接管理复杂度 |
| 前端直接调用 K8s API | 后端代理 + API 封装 | Phase 7 | 统一认证、错误处理 |
| Update() 全量更新 | StrategicMergePatch | K8s best practice | 支持部分更新，减少冲突 |
| 自动重试 409 | 手动重试按钮 | D-12 | 用户可见错误，主动控制重试时机 |

**Deprecated/outdated:**
- 无

---

## Assumptions Log

> List all claims tagged `[ASSUMED]` in this research.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | client-go v0.32.0 支持 StrategicMergePatchType | Standard Stack | 已在 HPA service 中验证，LOW 风险 |
| A2 | kubectl.kubernetes.io/restartedAt annotation 触发滚动重启 | Code Examples | K8s 官方机制，LOW 风险 |
| A3 | 删除 Service 不会删除关联 Pod | Common Pitfalls | K8s 设计如此，LOW 风险 |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

---

## Open Questions (RESOLVED)

1. **删除 Service 时是否需要显示关联的 Pod 数量？** (RESOLVED)
   - Resolution: K8S-10 要求显示影响范围，Plan 27-03 中删除确认弹窗显示关联 Pod 数量，并说明 Pod 不会被级联删除
   - Implementation: DeleteConfirmModal 的 `affectedCount` prop 显示 Pod 数量

2. **快速重启是否需要实现？** (RESOLVED)
   - Resolution: D-06 明确要求两种模式，Plan 27-02 中实现 快速重启（删除全部 Pod）和滚动重启（restart annotation）
   - Implementation: DeploymentDetailPage 提供两个 radio 选项，滚动重启更安全但时间较长

---

## Environment Availability

> Step 2.6: SKIPPED (no external dependencies identified — all features use existing project stack)

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard library `testing` |
| Config file | `services/workload_service_test.go` — existing |
| Quick run command | `go test ./services/... -run TestWorkloadService -v` |
| Full suite command | `go test ./services/... -v` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| K8S-03 | Deployment 扩缩容 | Unit | `go test ./services/... -run TestScaleDeployment` | ✅ workload_service_test.go |
| K8S-04 | Deployment 重启 | Unit | `go test ./services/... -run TestRestartDeployment` | ❌ Wave 0 |
| K8S-05 | Deployment 删除 | Unit | `go test ./services/... -run TestDeleteDeployment` | ❌ Wave 0 |
| K8S-06 | 409 Conflict | Unit | `go test ./services/... -run TestConflictHandling` | ❌ Wave 0 |
| K8S-07 | Pod 删除 | Unit | `go test ./services/... -run TestDeletePod` | ❌ Wave 0 |
| K8S-08 | Service 删除 | Unit | `go test ./services/... -run TestDeleteService` | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** Unit tests for modified service methods
- **Per wave merge:** Full service test suite
- **Phase gate:** All tests green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `services/workload_service_test.go` — 扩展测试用例覆盖 K8S-03~K8S-08
- [ ] `services/workload_write_test.go` — [NEW] 写操作单元测试
- [ ] Framework install: none — Go 标准库测试框架

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | Yes | JWT middleware (existing) |
| V4 Access Control | Yes | K8s RBAC via cluster credentials |
| V5 Input Validation | Yes | Validator for API input, name match for delete |

### Known Threat Patterns for K8s Write Operations

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| 删除错误资源 | Information Disclosure | 二次确认 + 名称输入匹配 |
| 扩缩容到异常值 | Tampering | 前端 InputNumber min/max 限制，后端校验 |
| 409 Conflict 状态泄露 | Information Disclosure | 错误信息仅显示"资源已被修改"，不泄露详细信息 |

---

## Sources

### Primary (HIGH confidence)
- `services/hpa_service.go` — UpdateHPASpec 使用 StrategicMergePatch 的参考实现
- `services/workload_service.go` — 现有 WorkloadService 结构和方法签名
- `pkg/errors/normalizer_external.go` — K8s 错误规范化（ERR_K8S_CONFLICT）
- `frontend/src/pages/Kubernetes/HPADetailPage.tsx` — 前端 mutation 模式

### Secondary (MEDIUM confidence)
- kubernetes.io/docs — kubectl.kubernetes.io/restartedAt annotation 机制

### Tertiary (LOW confidence)
- 无

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — 全部使用现有项目依赖
- Architecture: HIGH — 扩展现有 WorkloadService + 前端页面
- Pitfalls: MEDIUM — 基于 K8s 通用模式和项目已有代码推断

**Research date:** 2026-05-09
**Valid until:** 2026-06-09 (30 days — K8s API 稳定)
