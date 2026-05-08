# Phase 23: Foundation — Error Infrastructure - Context

**Gathered:** 2026-05-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 23 establishes the error tracking infrastructure for the SOM-Platform — pure foundation, no breaking changes. Deliverables: Request ID middleware, DomainError type, Chinese error message dictionary, structured logging enhancement, and Panic Recovery. All downstream phases (24–26) depend on these foundations.
</domain>

<decisions>
## Implementation Decisions

### Request ID Propagation
- **D-01:** Request ID 存放位置：Gin context + Context 透传（`c.Set("request_id", id)` + `context.WithValue(ctx, RequestIDKey, id)`）
- **D-02:** Context Key 定义位置：`pkg/errors` 包（`type RequestIDKey struct{}`），与 DomainError 同包统一管理
- **D-03:** 中间件注册位置：`main.go` 中 `gin.New()` 后立即注册，早于所有其他中间件（包括 logger 初始化）
- **D-04:** Header 名称：`X-Request-ID`（RFC 标准，AWS/GKE 通用，便于日志聚合工具对接）

### DomainError Struct Design
- **D-05:** 字段：5字段 — `Code string` + `Message string`（中文） + `Layer ErrorLayer` + `Cause error` + `RequestID string`（显式存储，方便定位问题）
- **D-06:** Layer 枚举：4层 — `Handler` / `Service` / `Repository` / `External`（精确对应调用栈每层）
- **D-07:** Go error 接口：实现 `Unwrap() error` 返回 Cause，支持 `errors.Is/As` 链式检查
- **D-08:** 构造函数：`DomainError.New(code, message, layer)` 创建新错误，`DomainError.Wrap(cause, code, message, layer)` 包装外部错误，职责清晰分离
- **D-09:** 额外接口：实现 `fmt.Stringer`，方便调试输出

### Chinese Error Message Dictionary + Zap Logger Enhancement
- **D-10:** 错误字典存储位置：Go 代码内 `map[string]string`（`pkg/errors/messages.go`），无外部依赖，编译时检查
- **D-11:** DomainError.Message 直接存中文消息字符串，构造时传入中文字符串，无需 lookup 查表
- **D-12:** Logger 增强：Context-aware wrapper — `logger.L().WithRequestID(ctx).Info(msg)`，每次调用传入 ctx，wrapper 自动注入 request_id/耗时/caller 字段
- **D-13:** Caller 信息：修改 `pkg/logger/logger.go` 的 Zap config — 启用 `zap.AddCaller()` + `zap.AddCallerSkip(skip)`

### Panic Recovery Mechanism
- **D-14:** 增强方式：新建 `pkg/errors/recovery.go`（独立于现有 `middleware/recovery.go`），更模块化
- **D-15:** HTTP 状态码：500 Internal Server Error（标准 HTTP 语义）
- **D-16:** 返回内容：泛用中文消息 `"服务器内部错误，请稍后重试"` + error code `ERR_INTERNAL_PANIC`，不暴露 panic 原始值

### Controller + Service Layer Changes
- **D-17:** Phase 23 同时改造现有 controller 层（auth_controller/k8s_controller/script_ctrl 等），将 `err.Error()` 替换为 DomainError 返回，使外部 client 错误归一化为中文消息
- **D-18:** Service 层逐步迁移到使用 `DomainError.Wrap(cause, ...)` 包装外部 client 错误

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/ROADMAP.md` §Phase 23 — Phase 23 goal, success criteria, dependency chain
- `.planning/REQUIREMENTS.md` §ERR-FOUNDATION-01/02/03/05/06, ERR-ISOLATION-01 — specific requirement definitions
- `middleware/recovery.go` — existing panic recovery implementation to enhance
- `pkg/response/response.go` — existing response helpers (Phase 24 will unify format)
- `pkg/logger/logger.go` — existing Zap logger to enhance with caller/context support
- `main.go` — gin engine setup and middleware registration entry point
- `routes/router.go` — route setup where middleware chain is configured
- `services/auth_service.go` — existing error handling patterns (errors.New usage)

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `middleware/recovery.go`: 现有 panic recovery 模式（defer/recover），可参考但不直接修改
- `pkg/response/response.go`: 现有 `Success()`/`Error()` 响应辅助函数，Phase 24 统一响应格式时改造
- `pkg/logger/logger.go`: 现有 Zap logger 实例，可直接修改 config 启用 caller

### Established Patterns
- Gin middleware 链注册在 `routes/router.go` Setup() 函数，`main.go` 调用
- Service 层调用外部 client 后直接返回 `error`，Controller 层用 `err.Error()` 拼接消息
- 所有 controller 用 `response.Error(c, httpCode, message)` 返回错误响应

### Integration Points
- New `pkg/errors` package: new domain error infrastructure used by all layers
- `main.go`: 新中间件在此注册
- Controller 层: 改造点，将直接 `err.Error()` 替换为 DomainError
- `pkg/logger/logger.go`: Zap config 增强

</codebase_context>

<specifics>
## Specific Ideas

- Request ID 需在所有 service 层日志中可见，service 方法签名需要增加 `ctx context.Context` 参数传递
- DomainError 的 `fmt.Stringer` 实现应输出包含 Code/Layer/Message 的格式化字符串，方便日志和调试输出
- Phase 23 的 controller 改造范围：所有直接暴露 `err.Error()` 给客户端的 controller 方法
- 错误码常量（ERR_K8S_*/ERR_DB_* 等）Phase 25 具体定义，Phase 23 只建立框架

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 23-Foundation — Error Infrastructure*
*Context gathered: 2026-05-08*
