---
phase: 27
slug: k8s-detail-operations
status: planned
created: 2026-05-09
plans_count: 3
plans_total_waves: 2
---

# Phase 27: K8s 详情页与操作 - Plans

**Phase Goal:** 用户可以查看 K8s 资源详情并进行写操作（扩缩容、重启、删除），所有删除操作带二次确认。K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试。

**Wave Structure:**

| Wave | Plans | Dependencies | Notes |
|------|-------|--------------|-------|
| 1 | 27-01, 27-02 | None | 并行执行，Service详情页和Deployment操作 |
| 2 | 27-03 | 27-01 (ServiceDetailPage) | Pod/Service删除，依赖Service详情页 |

---

## Plan 27-01: Service 详情页

**Objective:** 新建 Service 详情页，支持全字段展示和关联 Pod 列表跳转

**Requirements:** K8S-01, K8S-02

**Files Modified:**
- `frontend/src/pages/Kubernetes/ServiceDetailPage.tsx` (NEW)
- `frontend/src/App.tsx` (ADD route)
- `frontend/src/api/kubernetes.ts` (ADD getService method)

**Wave:** 1

**Autonomous:** true

**Must-Haves:**
- truths:
  - 用户可以查看 Service 详情页（全字段：名称/命名空间/类型/ClusterIP/标签/选择器/端口映射）
  - 用户可以从 Service 详情页跳转至关联的 Pod 列表
- artifacts:
  - path: "frontend/src/pages/Kubernetes/ServiceDetailPage.tsx"
    provides: "Service 详情页组件，全字段展示"
    min_lines: 200
  - path: "frontend/src/App.tsx"
    provides: "ServiceDetailPage 路由注册"
    contains: "/kubernetes/services/:namespace/:name"
- key_links:
  - from: "frontend/src/App.tsx"
    to: "ServiceDetailPage.tsx"
    via: "Route path"
    pattern: "services/:namespace/:name"

---

### Task 1: Create ServiceDetailPage component

<read_first>
- frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx (existing detail page pattern)
- frontend/src/pages/Kubernetes/PodDetailPage.tsx (existing detail page pattern)
- frontend/src/api/kubernetes.ts (existing k8sApi pattern)
</read_first>

<files>frontend/src/pages/Kubernetes/ServiceDetailPage.tsx</files>

<action>
创建 ServiceDetailPage.tsx，参考 DeploymentDetailPage.tsx 的页面结构：

1. 页面头部：返回按钮 + "Service 详情" 标题 + 类型 Tag (D-01)
2. Tab 结构：概览/事件/YAML (与 DeploymentDetailPage 一致)
3. 概览 Tab 内容（全字段展示 D-02）：
   - Service 基本信息 Card：名称、命名空间、类型、ClusterIP
   - 标签 Card：展示 metadata.labels
   - 选择器 Card：展示 spec.selector（如果没有 selector 则显示"无"）
   - 端口映射 Card：Table 展示 ports（name, port, targetPort, protocol）
4. 内嵌关联 Pod 列表（D-03）：
   - 使用 Table 展示与 Service selector 匹配的 Pod
   - 调用 k8sApi.listPods({ labelSelector: ... }) 获取关联 Pod
   - Table 列：名称、状态、重启次数、Age
   - 点击行使用 navigate 跳转到 PodDetailPage
5. YAML Tab：JSON 格式化展示 Service 对象 + 复制按钮

样式规范（来自 UI-SPEC.md）：
- Page header: p-6 container, flex items-center gap-4 mb-6
- 返回按钮带 ArrowLeftOutlined 图标
- 使用 Ant Design 组件：Tabs, Table, Card, Descriptions, Tag, Skeleton, Button
</action>

<verify>
<automated>grep -c "ServiceDetailPage" frontend/src/App.tsx</automated>
</verify>

<done>
Service 详情页可以访问 /kubernetes/services/:namespace/:name 路由，显示完整 Service 信息和关联 Pod 列表
</done>

---

### Task 2: Add ServiceDetailPage route and API method

<read_first>
- frontend/src/App.tsx (existing routes structure, lines 67-81)
- frontend/src/api/kubernetes.ts (existing k8sApi methods)
</read_first>

<files>
- frontend/src/App.tsx
- frontend/src/api/kubernetes.ts
</files>

<action>
1. 在 App.tsx 的 kubernetes/workloads Route 路由下添加 Service 详情页路由：
   path="namespaces/:namespace/services/:service" element={<ServiceDetailPage />}

2. 在 frontend/src/api/kubernetes.ts 的 k8sApi 对象中添加 getService 方法：
   - 方法签名：getService(clusterId: number, namespace: string, name: string): Promise<{ service: any }>
   - API 调用：GET /k8s/clusters/${clusterId}/namespaces/${namespace}/services/${name}
   - 返回 { service: ... } 格式
</action>

<verify>
<automated>grep -c "services/:service" frontend/src/App.tsx && grep -c "getService" frontend/src/api/kubernetes.ts</automated>
</verify>

<done>
ServiceDetailPage 已注册路由，k8sApi.getService 方法可用
</done>

---

## Plan 27-02: Deployment 写操作（扩缩容/重启/删除）

**Objective:** 实现 Deployment 扩缩容、重启、删除功能，包括后端 API 和前端交互

**Requirements:** K8S-03, K8S-04, K8S-05, K8S-06, K8S-09, K8S-10

**Files Modified:**
- `services/workload_service.go` (ADD ScaleDeployment, RestartDeployment, DeleteDeployment, CountDeploymentPods methods)
- `controllers/workload_controller.go` (ADD UpdateDeployment, DeleteDeployment controller methods)
- `routes/workload_routes.go` (ADD PATCH, DELETE routes for deployments)
- `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` (ADD scale/restart/delete buttons and mutations)
- `frontend/src/components/kubernetes/DeleteConfirmModal.tsx` (NEW)

**Wave:** 1

**Autonomous:** true

**Must-Haves:**
- truths:
  - 用户可以在 Deployment 详情页对 Deployment 进行扩缩容
  - 用户可以在 Deployment 详情页重启 Deployment（快速/滚动两种模式）
  - 用户可以在 Deployment 详情页删除 Deployment（带二次确认）
  - 删除操作前显示影响范围
  - 409 Conflict 时显示手动重试按钮
- artifacts:
  - path: "frontend/src/components/kubernetes/DeleteConfirmModal.tsx"
    provides: "可复用删除确认弹窗组件"
    min_lines: 60
  - path: "services/workload_service.go"
    provides: "ScaleDeployment, RestartDeployment, DeleteDeployment, CountDeploymentPods 方法"
    contains: "ScaleDeployment|RestartDeployment|DeleteDeployment|CountDeploymentPods"
- key_links:
  - from: "frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx"
    to: "services/workload_service.go"
    via: "PATCH /k8s/clusters/:id/namespaces/:ns/deployments/:name"
    pattern: "scaleDeployment|restartDeployment|deleteDeployment"

---

### Task 1: Backend - Add Deployment write operation methods

<read_first>
- services/workload_service.go (existing WorkloadService, reference StrategicMergePatch from services/hpa_service.go)
- services/hpa_service.go (UpdateHPASpec method, lines 139-147 for StrategicMergePatch pattern)
</read_first>

<files>services/workload_service.go</files>

<action>
在 services/workload_service.go 末尾添加以下方法：

1. ScaleDeployment - 使用 StrategicMergePatch 更新 spec.replicas：
   - 接收参数：clusterID uint, namespace, name string, replicas int32
   - 构建 patchData: {"spec": {"replicas": replicas}}
   - 使用 client.AppsV1().Deployments(namespace).Patch() with types.StrategicMergePatchType
   - 返回 &DeploymentDetailResponse{Deployment: result}
   - 错误处理使用 apperrors.NormalizeK8sError

2. RestartDeployment - 滚动重启（使用 kubectl.kubernetes.io/restartedAt annotation）：
   - 接收参数：clusterID uint, namespace, name string
   - 构建 patchData 在 spec.template.metadata.annotations 设置 "kubectl.kubernetes.io/restartedAt": time.Now().Format(time.RFC3339)
   - 使用 StrategicMergePatch
   - 返回更新后的 Deployment

3. DeleteDeployment - 删除 Deployment：
   - 接收参数：clusterID uint, namespace, name string
   - 直接调用 client.AppsV1().Deployments(namespace).Delete()

4. CountDeploymentPods - 计算 Deployment 下的 Pod 数量（用于删除确认）：
   - 接收参数：clusterID uint, namespace, deploymentName string
   - 使用 fieldSelector: "metadata.ownerReferences.name={deploymentName},metadata.ownerReferences.kind=Deployment"
   - 返回 len(pods.Items)

参考 services/hpa_service.go 的 UpdateHPASpec 方法实现 StrategicMergePatch 模式。
</action>

<verify>
<automated>grep -c "ScaleDeployment\|RestartDeployment\|DeleteDeployment\|CountDeploymentPods" services/workload_service.go</automated>
</verify>

<done>
WorkloadService 包含 ScaleDeployment, RestartDeployment, DeleteDeployment, CountDeploymentPods 方法，可处理 Deployment 写操作
</done>

---

### Task 2: Backend - Add controller methods and routes

<read_first>
- controllers/workload_controller.go (existing controller pattern, GetDeployment lines 233-262)
- routes/workload_routes.go (existing route pattern, lines 31-33)
</read_first>

<files>
- controllers/workload_controller.go
- routes/workload_routes.go
</files>

<action>
1. 在 controllers/workload_controller.go 添加 UpdateDeployment 方法：
   - 解析 PATCH 请求体：{replicas?: number, mode?: "scale"|"restart-fast"|"restart-rolling", resourceVersion?: string}
   - 根据 mode 调用对应 service 方法：
     - "scale" 或未指定 -> ScaleDeployment
     - "restart-rolling" -> RestartDeployment
     - "restart-fast" -> 删除所有 Pod（通过 ListPods + DeletePod）
   - 成功返回更新后的 DeploymentDetailResponse
   - 错误处理使用 DomainError 格式化

2. 在 controllers/workload_controller.go 添加 DeleteDeployment 方法：
   - 调用 service.DeleteDeployment
   - 成功后返回 nil

3. 在 routes/workload_routes.go 添加路由：
   - namespaces.PATCH("/deployments/:deployment", workloadCtrl.UpdateDeployment)
   - namespaces.DELETE("/deployments/:deployment", workloadCtrl.DeleteDeployment)
</action>

<verify>
<automated>grep -c "UpdateDeployment\|DeleteDeployment" controllers/workload_controller.go && grep -c "PATCH.*deployments/:deployment\|DELETE.*deployments/:deployment" routes/workload_routes.go</automated>
</verify>

<done>
Deployment 写操作 API 已注册：PATCH /k8s/clusters/:id/namespaces/:ns/deployments/:name 和 DELETE /k8s/clusters/:id/namespaces/:ns/deployments/:name
</done>

---

### Task 3: Frontend - Add operation buttons and DeleteConfirmModal

<read_first>
- frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx (existing page, MODIFY)
- frontend/src/pages/Kubernetes/HPADetailPage.tsx (useMutation pattern for reference)
- 27-UI-SPEC.md (UI 设计规范, D-04, D-05, D-06, D-09, D-12)
</read_first>

<files>
- frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx
- frontend/src/components/kubernetes/DeleteConfirmModal.tsx
</files>

<action>
1. 创建 DeleteConfirmModal.tsx 组件：
   - 接收 props: open, onCancel, onConfirm, resourceType, resourceName, affectedCount?, isDeleting?
   - 内部 state 管理 inputValue，与 resourceName 精确匹配
   - Modal 结构：title=`确认删除 ${resourceType}`，Alert 显示影响范围，Input 输入名称确认
   - 确认按钮 disabled 直到 inputValue === resourceName
   - 参考 UI-SPEC.md 第 148-176 行的布局

2. 修改 DeploymentDetailPage.tsx：
   - 添加 useState 管理 scalePopoverOpen, restartPopoverOpen, deleteModalOpen, showConflictBanner
   - 添加 useMutation 处理 scaleDeployment, restartDeployment, deleteDeployment
   - 页面头部添加操作按钮行（D-04）：
     - 扩缩容按钮：Popover 内含 InputNumber 和确认按钮（D-05）
     - 重启按钮：Popover 内含快速重启/滚动重启两个选项（D-06）
     - 删除按钮：危险按钮，打开 DeleteConfirmModal
   - 添加 409 Conflict Banner（D-12）：showConflictBanner && <Alert type="warning"> + 刷新按钮
   - 删除确认弹窗使用 DeleteConfirmModal，affectedCount 从 queryClient 获取 CountDeploymentPods

参考 HPADetailPage.tsx 的 useMutation 错误处理模式检测 409 Conflict。
</action>

<verify>
<automated>grep -c "DeleteConfirmModal" frontend/src/components/kubernetes/DeleteConfirmModal.tsx && grep -c "scaleMutation\|restartMutation\|deleteMutation" frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx</automated>
</verify>

<done>
Deployment 详情页支持扩缩容、重启、删除操作，删除带二次确认弹窗，409 Conflict 显示重试按钮
</done>

---

## Plan 27-03: Pod/Service 删除操作

**Objective:** 实现 Pod 详情页删除功能和 Service 详情页删除功能

**Requirements:** K8S-07, K8S-08, K8S-09, K8S-10

**Files Modified:**
- `services/workload_service.go` (ADD DeletePod, DeleteService methods)
- `controllers/workload_controller.go` (ADD DeletePod, DeleteService controller methods)
- `routes/workload_routes.go` (ADD DELETE routes for pods and services)
- `frontend/src/pages/Kubernetes/PodDetailPage.tsx` (ADD delete button and mutation)
- `frontend/src/pages/Kubernetes/ServiceDetailPage.tsx` (ADD delete button and mutation, from 27-01)

**Wave:** 2

**Depends On:** 27-01 (ServiceDetailPage must exist for Service delete to be added)

**Autonomous:** true

**Must-Haves:**
- truths:
  - 用户可以在 Pod 详情页删除 Pod（带二次确认）
  - 用户可以在 Service 详情页删除 Service（带二次确认）
  - 删除操作前显示影响范围
- artifacts:
  - path: "frontend/src/pages/Kubernetes/PodDetailPage.tsx"
    provides: "Pod 详情页删除按钮和确认弹窗"
    contains: "deleteMutation\|DeleteConfirmModal"
  - path: "frontend/src/pages/Kubernetes/ServiceDetailPage.tsx"
    provides: "Service 详情页删除按钮和确认弹窗"
    contains: "deleteMutation\|DeleteConfirmModal"
- key_links:
  - from: "frontend/src/pages/Kubernetes/PodDetailPage.tsx"
    to: "DELETE /k8s/clusters/:id/namespaces/:ns/pods/:pod"
    via: "deleteMutation"
  - from: "frontend/src/pages/Kubernetes/ServiceDetailPage.tsx"
    to: "DELETE /k8s/clusters/:id/namespaces/:ns/services/:service"
    via: "deleteMutation"

---

### Task 1: Backend - Add Pod and Service delete methods

<read_first>
- services/workload_service.go (existing WorkloadService, add after existing methods)
</read_first>

<files>services/workload_service.go</files>

<action>
在 services/workload_service.go 末尾添加：

1. DeletePod - 删除 Pod：
   - 接收参数：clusterID uint, namespace, podName string
   - 调用 client.CoreV1().Pods(namespace).Delete(ctx, podName, metav1.DeleteOptions{})
   - 错误处理使用 apperrors.NormalizeK8sError

2. DeleteService - 删除 Service：
   - 接收参数：clusterID uint, namespace, svcName string
   - 调用 client.CoreV1().Services(namespace).Delete(ctx, svcName, metav1.DeleteOptions{})
   - 错误处理使用 apperrors.NormalizeK8sError

这两个方法实现简单，直接调用 client-go 的 Delete 方法。
</action>

<verify>
<automated>grep -c "DeletePod\|DeleteService" services/workload_service.go</automated>
</verify>

<done>
WorkloadService 包含 DeletePod 和 DeleteService 方法
</done>

---

### Task 2: Backend - Add controller methods and routes for Pod and Service delete

<read_first>
- controllers/workload_controller.go (existing pattern)
- routes/workload_routes.go (existing pattern)
</read_first>

<files>
- controllers/workload_controller.go
- routes/workload_routes.go
</files>

<action>
1. 在 controllers/workload_controller.go 添加：
   - DeletePod 方法：解析 cluster_id, namespace, pod 参数，调用 svc.DeletePod
   - DeleteService 方法：解析 cluster_id, namespace, service 参数，调用 svc.DeleteService
   - 错误处理与现有 controller 方法一致（DomainError 格式化）

2. 在 routes/workload_routes.go 添加路由：
   - namespaces.DELETE("/pods/:pod", workloadCtrl.DeletePod)
   - namespaces.DELETE("/services/:service", workloadCtrl.DeleteService)
</action>

<verify>
<automated>grep -c "DeletePod\|DeleteService" controllers/workload_controller.go && grep -c "DELETE.*pods/:pod\|DELETE.*services/:service" routes/workload_routes.go</automated>
</verify>

<done>
Pod 和 Service 删除 API 已注册：DELETE /k8s/clusters/:id/namespaces/:ns/pods/:pod 和 DELETE /k8s/clusters/:id/namespaces/:ns/services/:service
</done>

---

### Task 3: Frontend - Add delete button to PodDetailPage and ServiceDetailPage

<read_first>
- frontend/src/pages/Kubernetes/PodDetailPage.tsx (MODIFY, add delete)
- frontend/src/pages/Kubernetes/ServiceDetailPage.tsx (MODIFY, add delete)
- frontend/src/components/kubernetes/DeleteConfirmModal.tsx (reference from 27-02)
</read_first>

<files>
- frontend/src/pages/Kubernetes/PodDetailPage.tsx
- frontend/src/pages/Kubernetes/ServiceDetailPage.tsx
</files>

<action>
1. 修改 PodDetailPage.tsx（参考 27-PATTERNS.md 第 418-486 行）：
   - 添加 useState 管理 deleteModalOpen, showConflictBanner
   - 添加 useMutation：deleteMutation 调用 k8sApi.deletePod
   - 页面头部 div 添加 ml-auto 后添加删除按钮（danger）
   - 添加 409 Conflict Banner（与 DeploymentDetailPage 一致）
   - 使用 DeleteConfirmModal 组件，显示 affectedCount=1（删除单个 Pod）

2. 修改 ServiceDetailPage.tsx（来自 27-01）：
   - 添加 useState 管理 deleteModalOpen, showConflictBanner
   - 添加 useMutation：deleteMutation 调用 k8sApi.deleteService
   - 页面头部 div 添加 ml-auto 后添加删除按钮（danger）
   - 添加 409 Conflict Banner
   - 使用 DeleteConfirmModal 组件，影响范围：Service 删除不影响 Pod，显示 affectedCount=0 或不显示 Alert

注意：Service 删除确认弹窗不显示关联 Pod 数量（因为 Service 删除不会删除 Pod）。
</action>

<verify>
<automated>grep -c "deleteMutation\|DeleteConfirmModal" frontend/src/pages/Kubernetes/PodDetailPage.tsx && grep -c "deleteMutation\|DeleteConfirmModal" frontend/src/pages/Kubernetes/ServiceDetailPage.tsx</automated>
</verify>

<done>
Pod 详情页和 Service 详情页都支持删除操作，带二次确认弹窗
</done>

---

## Threat Model

| Boundary | Description |
|----------|-------------|
| client -> API server | Untrusted input (namespace, resource name) crosses here |
| API server -> K8s API | Backend uses client-go with cluster credentials |

| Threat ID | Category | Component | Disposition | Mitigation Plan |
|-----------|----------|-----------|-------------|-----------------|
| T-27-01 | Tampering | Deployment scale | mitigate | InputNumber min/max validation (0-1000 replicas), backend validation |
| T-27-02 | Information Disclosure | Delete wrong resource | mitigate | DeleteConfirmModal requires exact name input match |
| T-27-03 | Information Disclosure | 409 Conflict error details | accept | Error message shows "资源已被修改" only, not internal details |

---

## Verification

**Phase-level verification checks:**

1. `curl http://localhost:8080/api/v1/k8s/clusters/1/namespaces/default/services/nginx` 返回 Service 详情
2. `curl -X PATCH http://localhost:8080/api/v1/k8s/clusters/1/namespaces/default/deployments/nginx -d '{"replicas":3}'` 扩缩容成功
3. `curl -X DELETE http://localhost:8080/api/v1/k8s/clusters/1/namespaces/default/deployments/nginx` 删除成功
4. 前端 Deployment 详情页显示扩缩容/重启/删除按钮
5. 前端删除弹窗输入错误名称时确认按钮 disabled
6. 前端 409 Conflict 时显示重试 Banner

---

## Output

After completion, create `.planning/phases/27-k8s/27-{NN}-SUMMARY.md` for each plan.
