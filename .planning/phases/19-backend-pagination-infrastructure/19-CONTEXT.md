# Phase 19: Backend Pagination Infrastructure - Context

**Gathered:** 2026-05-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 19 delivers: 共享分页类型 + WorkloadService/HPAService 所有 List 方法支持 limit/continue 分页。

**Scope:**
- 创建 `PaginatedResponse[T]` 泛型类型 (BACK-01, BACK-02)
- 更新 `ListDeployments` 支持分页 (DEPLOY-01, DEPLOY-02)
- 更新 `ListServices` 支持分页 (SVC-01, SVC-02)
- 更新 `ListConfigMaps` 支持分页 (CM-01, CM-02)
- 更新 `ListSecrets` 支持分页 (SEC-01, SEC-02)
- 更新 `ListHPAs` 支持分页 (HPA-01, HPA-02)

**This phase does NOT include:**
- Controller 层参数解析 (Phase 20)
- 前端分页控件 (Phase 21, 22)
- Continue token 过期处理 (v2)

**Already done (Phase 08):**
- `PodListResponse` 已包含分页结构：`Items`, `Continue`, `RemainingItemCount`
- `ListPods` 已支持 `limit` 和 `continueToken`

</domain>

<decisions>
## Implementation Decisions

### 默认 Limit 值
- **D-01:** 默认 limit = **20**
  - 理由：与现有 ListPods 保持一致，首屏加载快
  - 适用于所有 K8s 列表 API (Deployments, Services, ConfigMaps, Secrets, HPAs)

### 分页类型设计
- **D-02:** 使用 `PaginatedResponse[T]` 泛型类型作为统一分页响应结构
  - 理由：K8s API 所有列表响应结构一致 (items + continue + remainingItemCount)
  - Phase 08 的 `PodListResponse` 模式已验证，泛型可减少重复代码
  - 字段：`Items []T`, `Continue string`, `RemainingItemCount *int64`

### Service 方法签名
- **D-03:** 分页参数使用 (limit int, continueToken string) 作为方法参数
  - 理由：与现有 ListPods 签名保持一致
  - 签名：`ListDeployments(clusterID uint, namespace, fieldSelector, labelSelector string, limit int, continueToken string) (*PaginatedResponse[DeploymentResponse], error)`

### Continue Token 错误处理
- **D-04:** Continue token 无效或过期时返回空列表 + continue = ""
  - 理由：需求明确"Continue token 过期处理暂不实现"
  - 下游前端应处理 continue="" 作为结束信号

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/08-workload-service-layer/08-CONTEXT.md` — Phase 8 决策：D-04 Cursor 分页、D-05 Field/Label Selector、WorkloadService 模式
- `.planning/phases/09-hpa-management/09-CONTEXT.md` — Phase 9 决策：HPAService 独立于 WorkloadService

### Requirements
- `.planning/REQUIREMENTS.md` §v1.5 — BACK-01, BACK-02, DEPLOY-01~02, SVC-01~02, CM-01~02, SEC-01~02, HPA-01~02

### Existing Code
- `services/workload_service.go` — ListPods 分页实现参考，ListDeployments/Services/ConfigMaps/Secrets 当前无分页
- `services/workload_types.go` — 现有 `PodListResponse` 类型定义，分页结构已验证
- `services/hpa_service.go` — `ListHPAs` 当前无分页，需要更新
- `controllers/workload_controller.go` — Controller handler 模式参考

### K8s API
- `k8s.io/client-go` — Kubernetes list API 使用 continue token 进行分页
- `metav1.ListOptions` — Limit 和 Continue 字段

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `PodListResponse` — 现有分页响应结构，泛型 PaginatedResponse[T] 应保持相同字段
- `ListPods` 实现 — limit 校验模式 (`if limit <= 0 { limit = 20 }`) 可复用
- `ClusterRegistry.GetClientset(clusterID)` — 所有 Service 共用获取 Clientset 方式

### Established Patterns
- Cursor 分页：Phase 8 已建立 (limit + continue token)
- Service 模式：一个 Service 处理一类 K8s 资源
- 统一响应格式：`{code, message, data}`

### Integration Points
- Phase 20: Controller 层解析 limit 查询参数
- Phase 21: 前端 useK8sPaginatedList hook 使用 continue token
- Phase 22: 前端各页面组件使用分页

</codebase_context>

<specifics>
## Specific Ideas

- `PaginatedResponse[T]` 应定义在 `services/workload_types.go` 或新建 `services/pagination_types.go`
- `PodListResponse` 可考虑重构为 `PaginatedResponse[PodResponse]` 的别名，但需保持向后兼容
- HPA 使用独立的 `HPAService`，其 `ListHPAs` 方法签名需要类似更新

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

Continue token 过期处理 defer 到 v2。

</deferred>

---

*Phase: 19-backend-pagination-infrastructure*
*Context gathered: 2026-05-07*
