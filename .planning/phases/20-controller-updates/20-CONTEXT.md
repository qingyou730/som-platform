# Phase 20: Controller Updates - Context

**Gathered:** 2026-05-07
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 20 delivers: 更新所有 K8s 列表 Controller，解析 `limit` 和 `continue` 查询参数并传递给 Service 层。

**Scope:**
- 更新 `ListDeployments` handler — 解析 limit/continue 并传递给 WorkloadService
- 更新 `ListServices` handler — 解析 limit/continue 并传递给 WorkloadService
- 更新 `ListConfigMaps` handler — 解析 limit/continue 并传递给 WorkloadService
- 更新 `ListSecrets` handler — 解析 limit/continue 并传递给 WorkloadService
- 更新 `ListHPAs` handler — 解析 limit/continue 并传递给 HPAService

**This phase does NOT include:**
- Service 层分页逻辑 (Phase 19 完成)
- 前端分页控件 (Phase 21, 22)
- Continue token 过期处理 (v2)

</domain>

<decisions>
## Implementation Decisions

### 默认 Limit 值
- **D-01:** 默认 limit = **20**
  - 来源：Phase 19 D-01 决策
  - 适用于所有 K8s 列表 API

### Controller 参数解析模式
- **D-02:** 解析方式与 `ListPods` handler 保持一致
  - `limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))`
  - `continueToken := ctx.Query("continue")`
  - 理由：Phase 08 已建立模式，Phase 19 沿用，无需重复决策

### 错误处理
- **D-03:** Continue token 无效时，Service 层返回空列表 + continue = ""
  - 来源：Phase 19 D-04 决策
  - Controller 无需特殊处理

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/19-backend-pagination-infrastructure/19-CONTEXT.md` — Phase 19 决策：PaginatedResponse[T], D-01~D-04
- `.planning/phases/08-workload-service-layer/08-CONTEXT.md` — Phase 8 决策：Cursor 分页、WorkloadService 模式

### Requirements
- `.planning/REQUIREMENTS.md` §v1.5 — DEPLOY-03 (partial), SVC-03 (partial), CM-03 (partial), SEC-03 (partial), HPA-03 (partial)

### Existing Code
- `controllers/workload_controller.go` — ListPods handler 是参考实现（已完成 limit/continue 解析）
- `services/workload_service.go` — ListDeployments/Services/ConfigMaps/Secrets 方法签名（已接受 limit/continue）
- `services/hpa_service.go` — ListHPAs 方法签名（已接受 limit/continue）
- `services/workload_types.go` — PaginatedResponse[T] 类型定义

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reference Implementation
- `ListPods` handler (workload_controller.go:70-90) — 完整的 limit/continue 解析模式：
  ```go
  limit, _ := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
  continueToken := ctx.Query("continue")
  pods, err := c.svc.ListPods(clusterID, namespace, limit, continueToken, fieldSelector, labelSelector)
  ```

### Established Patterns
- Query 参数解析：`strconv.Atoi` + `ctx.DefaultQuery`
- Controller → Service 调用：方法签名已在 Phase 19 更新
- Service 返回：`*PaginatedResponse[T]` + `response.Success(ctx, resp)`

### Integration Points
- Phase 20 Controller 更新 → Phase 21 前端分页 Hooks
- 所有 5 个 handler 需要相同模式更新

</codebase_context>

<specifics>
## Specific Ideas

- 直接参考 `ListPods` handler 的参数解析代码，复制到其他 4 个 handler
- 无需修改 Service 层（Phase 19 已完成）
- 无需修改 router 配置（参数名一致：`limit`, `continue`）

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

Continue token 过期处理 defer 到 v2。

</deferred>

---

*Phase: 20-controller-updates*
*Context gathered: 2026-05-07*
