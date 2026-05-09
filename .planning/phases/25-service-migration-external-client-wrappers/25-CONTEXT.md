# Phase 25: Service Migration — External Client Wrappers - Context

**Gathered:** 2026-05-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 25 normalizes external client errors (K8s/client-go, GORM, Prometheus, SSH, Redis) into DomainError with Chinese messages, and propagates request context deadlines through the service layer instead of using context.Background().

**Deliverables:**
- K8s client-go errors mapped to DomainError (ResourceNotFound/Forbidden/Timeout/AlreadyExists)
- GORM errors (RecordNotFound/UniqueViolation/ForeignKeyViolation) mapped to DomainError
- Prometheus/SSH/Redis errors mapped to DomainError with Chinese messages
- Service layer passes request deadline context to external clients (no more context.Background())
- Unified error normalization entry points per client type
</domain>

<decisions>
## Implementation Decisions

### Error Normalization Entry Point Design
- **D-01:** 分层入口设计：每个client类型独立归一化函数，职责清晰易扩展
  - `NormalizeK8sError(cause error, requestID string) *DomainError`
  - `NormalizeGORMError(cause error, requestID string) *DomainError`
  - `NormalizeNetworkError(cause error, requestID string) *DomainError` — Prometheus/SSH/Redis共用

### Context Timeout Propagation
- **D-02:** Service方法签名统一加 `ctx context.Context` 参数，从controller层传入
  - 例如：`func (s *WorkloadService) ListPods(ctx context.Context, clusterID uint, namespace string, ...)`
  - 不再使用 `context.Background()` + 硬编码30s超时
- **D-03:** Controller层：将gin.Context的request context传递给service方法
  - `svc.ListPods(c.Request.Context(), clusterID, ...)`

### K8s client-go Error Recognition
- **D-04:** 混用 `k8s.io/apimachinery/pkg/api/errors` + `errors.Is/As`
  - 使用 `k8serr.IsAlreadyExists/IsNotFound/IsForbidden/IsTimeout` 判断错误类型
  - 使用 `errors.Is(err, target)` 链式检查，保留原错误链用于日志
  - Wrap时用中文消息，Cause保留原始error

### Prometheus HTTP Client Context Support
- **D-05:** 改造现有 `http.Client` 支持context
  - 将 `c.client.Get(url)` 改为 `c.client.Do(req.WithContext(ctx))`
  - 不引入新依赖（resty），复用量最小
- **D-06:** Prometheus错误类型：QueryError/Timeout/ConnectionFailed 均归一化为 `ERR_PROMETHEUS_*` 前缀中文消息

### Redis Error Normalization
- **D-07:** Redis复用 `NormalizeNetworkError`
  - go-redis v9的连接超时/读写超时/执行错误统一包装为 `ERR_REDIS_*`
  - 中文消息："Redis连接超时，请稍后重试"等

### SSH Error Normalization
- **D-08:** SSH错误复用 `NormalizeNetworkError`
  - 连接失败/认证失败/执行超时统一包装为 `ERR_SSH_*`
  - 中文消息："SSH连接失败，请检查网络"等

### GORM Error Classification
- **D-09:** 按错误类型分发，映射到不同DomainError：
  - `gorm.ErrRecordNotFound` → `ERR_NOT_FOUND` + "请求的资源不存在"
  - UniqueViolation → `ERR_CONFLICT` + "数据已存在，冲突"
  - ForeignKeyViolation → `ERR_BAD_REQUEST` + "数据关联错误"
- **D-10:** 使用 `errors.Is(err, gorm.ErrRecordNotFound)` 检查，GORM v2标准方式

### Claude's Discretion
- Service方法签名改造的scope：仅改造调用外部client的service方法，内部辅助函数可保持简单
- K8s错误映射的完整错误码列表（ERR_K8S_DEPLOYMENT_NOT_FOUND等）在planning阶段细化

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 23 Context (Foundation)
- `.planning/phases/23-foundation-error-infrastructure/23-CONTEXT.md` — Phase 23 decisions (DomainError struct, request ID middleware, D-17/D-18)
- `pkg/errors/domain_error.go` — DomainError type with Code/Message/Layer/Cause/RequestID fields
- `pkg/errors/messages.go` — Error message dictionary to be extended with K8s/DB/Prometheus errors

### Phase 24 Context (Response Format)
- `.planning/phases/24-breaking-response-format-frontend-errorboundary/24-CONTEXT.md` — Phase 24 decisions (response format, error boundary)

### Requirements
- `.planning/ROADMAP.md` §Phase 25 — Phase 25 goal, success criteria, dependency chain
- `.planning/REQUIREMENTS.md` §ERR-EXTERNAL-01/02/03/04/05, ERR-ISOLATION-03 — specific requirement definitions

### External Client Code
- `pkg/kube/client.go` — K8s REST config builder
- `services/workload_service.go` — K8s client calls using context.Background() (to be migrated)
- `services/hpa_service.go` — Another K8s client caller with context.Background()
- `pkg/monitoring/prometheus.go` — PrometheusClient using http.Client with fixed timeout
- `services/ssh_executor.go` — SSHExecutor already using ctx.Done() correctly
- `services/execution_svc.go` — Redis operations using context.Background()

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `pkg/errors/domain_error.go`: DomainError.Wrap() already exists for error wrapping
- `pkg/errors/messages.go`: Error dictionary to be extended with new codes
- `services/ssh_executor.go`: Already handles context correctly (ctx.Done() check)

### Established Patterns
- Service layer calls external clients and returns raw errors to controller
- Controller layer converts errors via DomainError messages (Phase 23 D-17)
- All K8s calls use `context.Background()` + 30s hardcoded timeout — this is the anti-pattern to fix
- GORM errors checked via `errors.Is(err, gorm.ErrRecordNotFound)` — scattered pattern

### Integration Points
- `services/workload_service.go`: Method signatures need ctx parameter added
- `services/hpa_service.go`: Method signatures need ctx parameter added
- `pkg/monitoring/prometheus.go`: HTTP calls need context injection
- `services/execution_svc.go`: Redis calls need context injection
- `controllers/k8s_controller.go`: Needs to pass gin.Context to service methods

</codebase_context>

<specifics>
## Specific Ideas

- K8s错误码示例：`ERR_K8S_DEPLOYMENT_NOT_FOUND`, `ERR_K8S_POD_FORBIDDEN`, `ERR_K8S_TIMEOUT`
- DB错误码示例：`ERR_DB_RECORD_NOT_FOUND`, `ERR_DB_UNIQUE_VIOLATION`, `ERR_DB_FOREIGN_KEY_VIOLATION`
- Network错误码前缀：`ERR_PROMETHEUS_*`, `ERR_REDIS_*`, `ERR_SSH_*`
- 硬编码超时替换：30s (K8s) → request context deadline passed from controller

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 25-Service Migration — External Client Wrappers*
*Context gathered: 2026-05-09*
