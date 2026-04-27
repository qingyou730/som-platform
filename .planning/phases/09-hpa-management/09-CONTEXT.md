# Phase 9: HPA Management - Context

**Gathered:** 2026-04-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 9 delivers: HPA (Horizontal Pod Autoscaler) 完整管理能力 — 列表查看、详情查看、调整副本数、调整目标阈值。核心依赖 Phase 8 建立的 WorkloadService 模式和 ClusterRegistry。

</domain>

<decisions>
## Implementation Decisions

### API 版本
- **D-01:** 使用 `autoscaling/v2` API
  - 理由：支持 CPU + 内存双指标，比 v1 更丰富；条件 (conditions) 结构更完善
  - HPA-01/02 显示目标 CPU/内存，HPA-04 调整这两个阈值

### 服务架构
- **D-02:** 独立的 HPAService，与 WorkloadService 平级
  - 理由：HPA 是写操作（调整配置），而 WorkloadService 以只读为主；保持关注点分离
  - HPAService 复用 ClusterRegistry.GetClientset(clusterID) 获取 Clientset

### API 路由设计
- **D-03:** 遵循 Phase 8 WorkloadService 路径风格
  - 理由：保持 K8s 路由一致性
  - 列表: `GET /api/v1/k8s/clusters/:cluster_id/hpas`
  - 详情: `GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name`
  - 更新: `PATCH /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/hpas/:name`
  - 注意：HPA 是集群级别资源但属于 Namespace scope，路径包含 namespace

### 更新语义
- **D-04:** 使用 PATCH 更新 HPA 配置
  - 理由：部分字段更新（只改 min/max 或只改 target），不需要完整替换
  - Scale 子资源使用 `client.AutoscalingV2().HorizontalPodAutoscalers(namespace).UpdateScale()`

### Claude's Discretion
- HPA 事件 (Events) 获取方式 — events vs conditions
- HPAListResponse 分页策略 — 是否复用 Cursor 分页
- HPADetailResponse 中 ScaleTarget (关联的 Deployment) 的解析方式
- HPAService 中 response 结构体字段命名

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/08-workload-service-layer/08-CONTEXT.md` — Phase 8 决策：WorkloadService 模式、Cursor 分页、Field/Label Selector、SSE 日志流
- `.planning/phases/07-data-models-kubeconfig-foundation/07-CONTEXT.md` — Phase 7 决策：ClusterRegistry 模式、client-go Typed Client

### Requirements
- `.planning/REQUIREMENTS.md` §HPA — HPA-01~HPA-04

### State
- `.planning/STATE.md` — v1.2 K8s 集群管理 milestone

### Existing Code
- `services/workload_service.go` — WorkloadService 模式参考，HPA Service 结构参考
- `services/workload_types.go` — Response 类型定义风格参考
- `controllers/workload_controller.go` — Controller handler 模式参考
- `routes/workload_routes.go` — 路由注册模式参考
- `pkg/kube/client.go` — BuildRESTConfig 工具

### K8s API
- `k8s.io/api/autoscaling/v2` — HPA v2 API 类型定义
- `k8s.io/client-go` — HorizontalPodAutoscaler client 使用方式

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `ClusterRegistry.GetClientset(clusterID)` — HPA 操作同样需要获取 Clientset
- `pkg/kube/client.go` — kubeconfig 解析工具（HPAService 可能需要复用）

### Established Patterns
- 统一 Service 模式：一个 Service 处理一类 K8s 资源
- GORM + MySQL：模型风格（Phase 7 Cluster 模型参考）
- 统一响应格式：`{code, message, data}`
- Cursor 分页：Phase 8 建立的分页模式

### Integration Points
- Phase 10 前端集成：HPA 页面需要调用 Phase 9 建立的 API
- WorkloadService：HPA 详情页需要展示关联的 Deployment（需要调用 WorkloadService）

</codebase_context>

<specifics>
## Specific Ideas

- HPA-01 列表字段：名称、命名空间、最小/最大副本数、当前副本数、目标 CPU%、目标内存%
- HPA-02 详情字段：关联的 Deployment、扩缩容条件 (conditions)、历史事件 (events)
- HPA-03 调整：minReplicas、maxReplicas
- HPA-04 调整：targetCPUUtilizationPercentage、targetMemoryUtilizationPercentage（v2 支持内存）
- ScaleTarget 解析：HPA.status.scaleTargetRef 包含 kind (Deployment) 和 name

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 09-hpa-management*
*Context gathered: 2026-04-27*
