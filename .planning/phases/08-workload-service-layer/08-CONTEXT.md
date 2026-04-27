# Phase 8: Workload Service Layer - Context

**Gathered:** 2026-04-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 8 delivers: Workload 服务层，支持 Pod/Deployment/Service/ConfigMap 列表和详情、集群总览（节点/统计）、容器日志获取。核心依赖 Phase 7 建立的 ClusterRegistry 多集群管理。

</domain>

<decisions>
## Implementation Decisions

### 服务层结构
- **D-01:** 统一的 WorkloadService 处理所有 K8s 资源操作
  - 理由：read-only 操作模式相似，减少 Service 数量，与 ClusterService 风格一致
  - 方法按资源类型组织：ListPods、GetPod、ListDeployments、GetDeployment 等

### API 路由设计
- **D-02:** 使用 Path 参数风格
  - 理由：RESTful 风格，语义清晰，cluster_id 和 namespace 都是路径的一部分
  - 示例：`GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods`
  - 日志流：`GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods/:pod/logs/stream`

### 日志获取方式
- **D-03:** 容器日志使用 SSE (Server-Sent Events)
  - 理由：单向推送简单，HTTP 兼容性好；Phase 5 WebSocket 用于双向执行日志，Phase 8 容器日志只需单向推送
  - 支持多容器选择：`?container=container1&container=container2`
  - 支持时间范围：`?sinceSeconds=300` 或 `?sinceTime=2024-01-01T00:00:00Z`

### 分页策略
- **D-04:** 使用 Cursor 分页
  - 理由：K8s API 原生使用 continue token，大数据量场景性能更好
  - 参数：`?limit=20&continue=token`
  - 响应包含 `continue` token 用于下一页

### 资源过滤方式
- **D-05:** 同时支持 Field Selector 和 Label Selector
  - 理由：WORKLOAD-07 需要"按名称、标签、Namespace 筛选"，两种方式互补
  - Field Selector：`?fieldSelector=metadata.name=my-pod`
  - Label Selector：`?labelSelector=app=nginx,env=prod`

### Claude's Discretion
- Namespace 列表获取的具体 API 路径设计
- Pod 事件 (Events) 获取和聚合方式
- Secret 数据解码处理（base64）
- 节点 CPU/内存数据格式（是否需要转换）
- 各资源类型响应结构体设计

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/07-data-models-kubeconfig-foundation/07-CONTEXT.md` — Phase 7 决策：ClusterRegistry 模式、client-go Typed Client、Casbin RBAC

### Requirements
- `.planning/REQUIREMENTS.md` §OVERVIEW — OVERVIEW-01~03 (集群总览)
- `.planning/REQUIREMENTS.md` §WORKLOAD — WORKLOAD-01~07 (Pod/Deployment/Service/ConfigMap)
- `.planning/REQUIREMENTS.md` §LOGS — LOGS-01~03 (容器日志)

### State
- `.planning/STATE.md` §Accumulated Context — "ClusterRegistry模式" 决策

### Existing Code
- `services/cluster_registry.go` — GetClientset(clusterID) 方法，Phase 8 需要调用此方法获取 Clientset
- `services/cluster_service.go` — ClusterService 模式参考
- `pkg/kube/client.go` — BuildRESTConfig 工具

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `ClusterRegistry.GetClientset(clusterID)` — 已封装获取 Clientset 的逻辑
- `pkg/kube/client.go` — kubeconfig 解析工具

### Established Patterns
- 统一 WorkloadService 模式：类似 ClusterService，一个 Service 处理多种资源
- GORM + MySQL：模型风格
- 统一响应格式：`{code, message, data}`

### Integration Points
- Phase 9: HPA 管理需要复用 WorkloadService 的 Deployment 查询
- Phase 10: 前端 K8s 页面需要调用这些 API

</codebase_context>

<specifics>
## Specific Ideas

- 集群总览需要：API Server 版本、节点数、Namespace 数、Total Pods/Running/Failed/Pending
- Pod 详情需要：容器列表、资源使用 (CPU/内存 limits/requests)、事件、标签注解
- Deployment 详情需要：Pod 模板、副本数策略 (Replicas)、更新策略 (Strategy)
- Service 列表需要：名称、类型 (ClusterIP/NodePort/LoadBalancer)、ClusterIP、端口、关联 Pod 选择器
- ConfigMap/Secret 列表需要：名称、命名空间、类型、Keys 数量

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 08-workload-service-layer*
*Context gathered: 2026-04-27*
