# Phase 27: K8s 详情页与操作 - Pattern Map

**Mapped:** 2026-05-09
**Files analyzed:** 8 new/modified files
**Analogs found:** 8 / 8

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `services/workload_service.go` | service | CRUD | `services/hpa_service.go` | role-match |
| `routes/workload_routes.go` | route | request-response | `routes/workload_routes.go` | exact |
| `controllers/workload_controller.go` | controller | request-response | `controllers/workload_controller.go` | exact |
| `frontend/src/pages/Kubernetes/ServiceDetailPage.tsx` | component | request-response | `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` | role-match |
| `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` | component | request-response | `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` | exact |
| `frontend/src/pages/Kubernetes/PodDetailPage.tsx` | component | request-response | `frontend/src/pages/Kubernetes/PodDetailPage.tsx` | exact |
| `frontend/src/api/kubernetes.ts` | service | CRUD | `frontend/src/api/kubernetes.ts` | exact |
| `frontend/src/components/kubernetes/DeleteConfirmModal.tsx` | component | request-response | UI-SPEC.md (lines 148-176) | spec-ref |

---

## Pattern Assignments

### `services/workload_service.go` (service, CRUD)

**Analog:** `services/hpa_service.go` (UpdateHPASpec method, lines 92-151)

**Import pattern** (existing `services/workload_service.go` lines 1-20):
```go
import (
    "context"
    "encoding/json"
    "fmt"
    "time"

    autoscalingv2 "k8s.io/api/autoscaling/v2"
    corev1 "k8s.io/api/core/v1"
    metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
    "k8s.io/apimachinery/pkg/types"

    apperrors "som-platform/pkg/errors"
)
```

**StrategicMergePatch pattern for scale** (from `services/hpa_service.go` lines 139-147):
```go
patchBytes, err := json.Marshal(patchData)
if err != nil {
    return nil, fmt.Errorf("failed to marshal patch data: %w", err)
}

result, err := client.AutoscalingV2().HorizontalPodAutoscalers(namespace).Patch(
    ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
if err != nil {
    return nil, apperrors.NormalizeK8sError(err, "patch HPA")
}
```

**Deployment scale method pattern** (apply to new ScaleDeployment method):
```go
func (s *WorkloadService) ScaleDeployment(ctx context.Context, clusterID uint, namespace, name string, replicas int32, resourceVersion string) (*DeploymentDetailResponse, error) {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return nil, err
    }

    patchData := map[string]interface{}{
        "spec": map[string]interface{}{
            "replicas": replicas,
        },
    }
    patchBytes, err := json.Marshal(patchData)
    if err != nil {
        return nil, fmt.Errorf("failed to marshal patch: %w", err)
    }

    result, err := client.AppsV1().Deployments(namespace).Patch(
        ctx, name, types.StrategicMergePatchType, patchBytes, metav1.PatchOptions{})
    if err != nil {
        return nil, apperrors.NormalizeK8sError(err, "scale deployment")
    }

    return &DeploymentDetailResponse{Deployment: result}, nil
}
```

**Rolling restart via annotation pattern** (from RESEARCH.md Code Examples):
```go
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

**Delete pattern** (from RESEARCH.md Pattern 4):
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

---

### `routes/workload_routes.go` (route, request-response)

**Analog:** `routes/workload_routes.go` (existing file)

**Route registration pattern** (lines 10-47):
```go
func RegisterWorkloadRoutes(rg *gin.RouterGroup, workloadCtrl *controllers.WorkloadController, jwtMW *jwt.GinJWTMiddleware) {
    k8s := rg.Group("/k8s")
    k8s.Use(jwtMW.MiddlewareFunc())
    {
        // Cluster-level routes (no namespace)
        clusters := k8s.Group("/clusters/:cluster_id")
        {
            // Namespace-scoped routes
            namespaces := clusters.Group("/namespaces/:namespace")
            {
                // Deployments - ADD PATCH/DELETE routes
                namespaces.GET("/deployments/:deployment", workloadCtrl.GetDeployment)
                namespaces.PATCH("/deployments/:deployment", workloadCtrl.UpdateDeployment)    // ADD
                namespaces.DELETE("/deployments/:deployment", workloadCtrl.DeleteDeployment) // ADD

                // Pods - ADD DELETE route
                namespaces.GET("/pods/:pod", workloadCtrl.GetPod)
                namespaces.DELETE("/pods/:pod", workloadCtrl.DeletePod)                      // ADD

                // Services - ADD DELETE route
                namespaces.GET("/services/:service", workloadCtrl.GetService)
                namespaces.DELETE("/services/:service", workloadCtrl.DeleteService)           // ADD
            }
        }
    }
}
```

---

### `controllers/workload_controller.go` (controller, request-response)

**Analog:** `controllers/workload_controller.go` (existing file, lines 233-262)

**Controller method pattern with error handling** (from GetDeployment, lines 233-262):
```go
func (c *WorkloadController) UpdateDeployment(ctx *gin.Context) {
    clusterID, ok := parseClusterID(ctx)
    if !ok {
        return
    }

    namespace := ctx.Param("namespace")
    deploymentName := ctx.Param("deployment")

    if namespace == "" || deploymentName == "" {
        requestID, _ := ctx.Get("request_id")
        requestIDStr, _ := requestID.(string)
        response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and deployment are required", errors.LayerHandler, requestIDStr))
        return
    }

    var req struct {
        Replicas        int32  `json:"replicas"`
        ResourceVersion string `json:"resourceVersion"`
        Mode            string `json:"mode"` // "scale", "restart-fast", "restart-rolling"
    }
    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "invalid request body", errors.LayerHandler, ""))
        return
    }

    result, err := c.svc.UpdateDeployment(ctx.Request.Context(), clusterID, namespace, deploymentName, &req)
    if err != nil {
        var domainErr *errors.DomainError
        if stderrors.As(err, &domainErr) {
            response.Error(ctx, http.StatusInternalServerError, domainErr)
        } else {
            response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
        }
        return
    }

    response.Success(ctx, result)
}

func (c *WorkloadController) DeleteDeployment(ctx *gin.Context) {
    clusterID, ok := parseClusterID(ctx)
    if !ok {
        return
    }

    namespace := ctx.Param("namespace")
    deploymentName := ctx.Param("deployment")

    if namespace == "" || deploymentName == "" {
        requestID, _ := ctx.Get("request_id")
        requestIDStr, _ := requestID.(string)
        response.Error(ctx, http.StatusBadRequest, errors.New("ERR_INVALID_REQUEST", "namespace and deployment are required", errors.LayerHandler, requestIDStr))
        return
    }

    if err := c.svc.DeleteDeployment(ctx.Request.Context(), clusterID, namespace, deploymentName); err != nil {
        var domainErr *errors.DomainError
        if stderrors.As(err, &domainErr) {
            response.Error(ctx, http.StatusInternalServerError, domainErr)
        } else {
            response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
        }
        return
    }

    response.Success(ctx, nil)
}
```

---

### `frontend/src/pages/Kubernetes/ServiceDetailPage.tsx` (component, request-response)

**Analog:** `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` (existing file)

**Page structure pattern** (from DeploymentDetailPage.tsx lines 326-348):
```typescript
export default function ServiceDetailPage() {
  const { namespace: urlNamespace = '', name = '' } = useParams<{ namespace: string; name: string }>();
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>() || {};
  const namespace = selectedNamespace || urlNamespace;
  const navigate = useNavigate();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);

  const { data: serviceDetail, isLoading } = useQuery({
    queryKey: ['service', selectedClusterId, namespace, name],
    queryFn: () => k8sApi.getService(selectedClusterId!, namespace, name),
    enabled: !!selectedClusterId && !!namespace && !!name,
  });

  // ... (tabItems with Overview/Events/YAML, similar to DeploymentDetailPage)

  return (
    <div className="p-6">
      {/* Page Header - D-01, D-04 style */}
      <div className="flex items-center gap-4 mb-6">
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
        <h1 className="text-2xl font-semibold">Service 详情</h1>
        {/* Action buttons row - D-10 (delete) */}
        <div className="flex items-center gap-2 ml-auto">
          <Button danger onClick={() => setDeleteModalOpen(true)}>删除</Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs items={tabItems} />
    </div>
  );
}
```

**Service detail response type** (from `services/workload_types.go` or use `corev1.Service` directly):
```typescript
// frontend/src/api/kubernetes.ts
export interface ServiceDetailResponse {
  service: any; // corev1.Service object
}
```

---

### `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` (component, request-response)

**Analog:** `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` (existing file)

**Add operation buttons in header** (MODIFY existing file, reference HPADetailPage.tsx useMutation pattern lines 40-51):

**Imports to add** (top of file):
```typescript
import { useState } from 'react';
import { Popover, InputNumber, Alert } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
```

**Action buttons pattern** (add after page header, before Tabs - D-04):
```typescript
const [scalePopoverOpen, setScalePopoverOpen] = useState(false);
const [restartPopoverOpen, setRestartPopoverOpen] = useState(false);
const [deleteModalOpen, setDeleteModalOpen] = useState(false);
const [showConflictBanner, setShowConflictBanner] = useState(false);
const queryClient = useQueryClient();

const scaleMutation = useMutation({
  mutationFn: (data: { replicas: number; resourceVersion: string }) =>
    k8sApi.scaleDeployment(selectedClusterId!, namespace, deployment!, data),
  onSuccess: () => {
    message.success('扩缩容成功');
    queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
    setScalePopoverOpen(false);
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

const restartMutation = useMutation({
  mutationFn: (data: { mode: 'fast' | 'rolling'; resourceVersion: string }) =>
    k8sApi.restartDeployment(selectedClusterId!, namespace, deployment!, data),
  onSuccess: () => {
    message.success('重启命令已发送');
    queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
    setRestartPopoverOpen(false);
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
```

**Action buttons JSX** (add in header div):
```tsx
{/* 409 Conflict Banner - D-12, D-13 */}
{showConflictBanner && (
  <Alert
    type="warning"
    message="资源已被其他操作修改"
    description="请刷新页面后重试操作"
    showIcon
    action={
      <Button size="small" onClick={() => {
        setShowConflictBanner(false);
        queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
      }}>
        刷新
      </Button>
    }
  />
)}

{/* Scale Button - D-05 */}
<Popover
  open={scalePopoverOpen}
  onOpenChange={setScalePopoverOpen}
  trigger="click"
  content={
    <div className="space-y-4">
      <InputNumber min={0} value={deploymentDetail?.deployment?.spec?.replicas} />
      <Button type="primary" onClick={() => scaleMutation.mutate({
        replicas: deploymentDetail.deployment.spec.replicas,
        resourceVersion: deploymentDetail.deployment.metadata.resourceVersion
      })}>确认扩缩容</Button>
    </div>
  }
>
  <Button>扩缩容</Button>
</Popover>

{/* Restart Button - D-06 */}
<Popover
  open={restartPopoverOpen}
  onOpenChange={setRestartPopoverOpen}
  trigger="click"
  content={
    <div className="space-y-4">
      <Button block onClick={() => restartMutation.mutate({ mode: 'fast', resourceVersion: deploymentDetail.deployment.metadata.resourceVersion })}>
        快速重启
      </Button>
      <p className="text-xs text-gray-500">删除全部 Pod，K8s 自动重建</p>
      <Button block onClick={() => restartMutation.mutate({ mode: 'rolling', resourceVersion: deploymentDetail.deployment.metadata.resourceVersion })}>
        滚动重启
      </Button>
      <p className="text-xs text-gray-500">K8s 原生滚动式重启，更安全</p>
    </div>
  }
>
  <Button>重启</Button>
</Popover>

{/* Delete Button */}
<Button danger onClick={() => setDeleteModalOpen(true)}>删除</Button>
```

---

### `frontend/src/pages/Kubernetes/PodDetailPage.tsx` (component, request-response)

**Analog:** `frontend/src/pages/Kubernetes/PodDetailPage.tsx` (existing file)

**Add delete button and mutation** (MODIFY existing file):

**Import to add**:
```typescript
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
```

**State and mutation** (add after existing state declarations):
```typescript
const [deleteModalOpen, setDeleteModalOpen] = useState(false);
const [showConflictBanner, setShowConflictBanner] = useState(false);
const queryClient = useQueryClient();

const deleteMutation = useMutation({
  mutationFn: () => k8sApi.deletePod(selectedClusterId!, namespace, pod!),
  onSuccess: () => {
    message.success('删除成功');
    navigate(-1);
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
```

**Add delete button in header** (after existing header content):
```tsx
<div className="flex items-center gap-4 mb-6">
  <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
  <h1 className="text-2xl font-semibold">Pod 详情</h1>
  {podInfo && (
    <Tag color={POD_STATUS_COLORS[podInfo?.status?.phase || ''] || 'default'}>
      {POD_STATUS_TEXT[podInfo?.status?.phase || ''] || podInfo?.status?.phase}
    </Tag>
  )}
  {/* D-07: Add delete button */}
  <div className="ml-auto">
    <Button danger onClick={() => setDeleteModalOpen(true)}>删除</Button>
  </div>
</div>

{/* D-12, D-13: 409 Conflict Banner */}
{showConflictBanner && (
  <Alert
    type="warning"
    message="资源已被其他操作修改"
    description="请刷新页面后重试操作"
    showIcon
    action={
      <Button size="small" onClick={() => {
        setShowConflictBanner(false);
        queryClient.invalidateQueries({ queryKey: ['pod', selectedClusterId, namespace, pod] });
      }}>
        刷新
      </Button>
    }
  />
)}
```

---

### `frontend/src/api/kubernetes.ts` (service, CRUD)

**Analog:** `frontend/src/api/kubernetes.ts` (existing file)

**Add mutation API methods** (after existing k8sApi methods, around line 394):

```typescript
// ============ K8s Write Operations ============

// Scale Deployment
interface ScaleDeploymentRequest {
  replicas: number;
  resourceVersion: string;
  mode?: 'scale' | 'restart-fast' | 'restart-rolling';
}

interface ScaleDeploymentResponse {
  deployment: any;
}

export const k8sApi = {
  // ... existing methods ...

  // Deployment mutations
  scaleDeployment: async (
    clusterId: number,
    namespace: string,
    name: string,
    data: ScaleDeploymentRequest
  ): Promise<ScaleDeploymentResponse> => {
    const response = await apiClient.patch(
      `/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`,
      data
    );
    return response.data.data;
  },

  restartDeployment: async (
    clusterId: number,
    namespace: string,
    name: string,
    data: { mode: 'fast' | 'rolling'; resourceVersion: string }
  ): Promise<ScaleDeploymentResponse> => {
    const response = await apiClient.patch(
      `/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`,
      { mode: data.mode, resourceVersion: data.resourceVersion }
    );
    return response.data.data;
  },

  deleteDeployment: async (
    clusterId: number,
    namespace: string,
    name: string
  ): Promise<void> => {
    await apiClient.delete(
      `/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments/${name}`
    );
  },

  // Pod mutations
  deletePod: async (
    clusterId: number,
    namespace: string,
    podName: string
  ): Promise<void> => {
    await apiClient.delete(
      `/k8s/clusters/${clusterId}/namespaces/${namespace}/pods/${podName}`
    );
  },

  // Service mutations
  deleteService: async (
    clusterId: number,
    namespace: string,
    svcName: string
  ): Promise<void> => {
    await apiClient.delete(
      `/k8s/clusters/${clusterId}/namespaces/${namespace}/services/${svcName}`
    );
  },

  getService: async (clusterId: number, namespace: string, name: string): Promise<{ service: any }> => {
    const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/services/${name}`);
    return response.data.data;
  },
};
```

---

### `frontend/src/components/kubernetes/DeleteConfirmModal.tsx` (component, request-response)

**Analog:** UI-SPEC.md (lines 148-176)

**DeleteConfirmModal component pattern** (from UI-SPEC.md):

```typescript
import { useState } from 'react';
import { Modal, Button, Alert, Input } from 'antd';

interface DeleteConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  resourceType: string;       // "Deployment" / "Pod" / "Service"
  resourceName: string;
  affectedCount?: number;      // 影响范围，如 "3 个 Pod"
  isDeleting?: boolean;
}

export function DeleteConfirmModal({
  open,
  onCancel,
  onConfirm,
  resourceType,
  resourceName,
  affectedCount,
  isDeleting = false,
}: DeleteConfirmModalProps) {
  const [inputValue, setInputValue] = useState('');
  const nameMatches = inputValue === resourceName;

  return (
    <Modal
      title={`确认删除 ${resourceType}`}
      open={open}
      onCancel={onCancel}
      footer={[
        <Button key="cancel" onClick={onCancel}>取消</Button>,
        <Button
          key="confirm"
          type="primary"
          danger
          disabled={!nameMatches}
          loading={isDeleting}
          onClick={onConfirm}
        >
          确认删除
        </Button>,
      ]}
    >
      {affectedCount !== undefined && affectedCount > 0 && (
        <Alert
          type="warning"
          message={`此操作将删除 ${affectedCount} 个相关资源，且不可撤销`}
        />
      )}
      <div className="mt-4">
        <label className="text-sm block mb-2">
          请输入 "{resourceName}" 确认删除
        </label>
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

---

## Shared Patterns

### Authentication

**Source:** `routes/workload_routes.go` (line 13)
**Apply to:** All backend route registrations
```go
k8s := rg.Group("/k8s")
k8s.Use(jwtMW.MiddlewareFunc())
```

### Error Handling

**Source:** `controllers/workload_controller.go` (lines 250-260)
**Apply to:** All controller methods
```go
var domainErr *errors.DomainError
if stderrors.As(err, &domainErr) {
    response.Error(ctx, http.StatusInternalServerError, domainErr)
} else {
    response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_INTERNAL", "系统内部错误，请稍后重试", errors.LayerHandler, ""))
}
```

### 409 Conflict Detection

**Source:** `frontend/src/pages/Kubernetes/HPADetailPage.tsx` (lines 48-50)
**Apply to:** All frontend useMutation onError handlers
```typescript
onError: (err: any) => {
  const errorCode = err?.response?.data?.code;
  if (errorCode === 'ERR_K8S_CONFLICT' || err?.message?.includes('409')) {
    setShowConflictBanner(true);
  } else {
    message.error(err?.response?.data?.message || '操作失败');
  }
},
```

### Page Header Pattern

**Source:** `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` (lines 329-342)
**Apply to:** All K8s detail pages
```tsx
<div className="flex items-center gap-4 mb-6">
  <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
  <h1 className="text-2xl font-semibold">{PageTitle} 详情</h1>
  {status && <Tag color={...}>{statusText}</Tag>}
</div>
```

### K8s API Error Normalization

**Source:** `services/hpa_service.go` (line 54), `services/workload_service.go` (line 274)
**Apply to:** All service methods using client-go
```go
return nil, apperrors.NormalizeK8sError(err, "operation description")
```

---

## No Analog Found

Files with no close match in the codebase (planner should use RESEARCH.md patterns instead):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| N/A | - | - | All files have analogs |

---

## Metadata

**Analog search scope:**
- Backend: `services/`, `controllers/`, `routes/`
- Frontend: `frontend/src/pages/Kubernetes/`, `frontend/src/api/`, `frontend/src/components/`

**Files scanned:**
- Backend Go: 4 service files, 3 controller files, 5 route files
- Frontend TSX: 8 detail page components, 1 API client file, 5 component files

**Pattern extraction date:** 2026-05-09

**Ready for Planning**

Pattern mapping complete. Planner can now reference analog patterns in PLAN.md files.
