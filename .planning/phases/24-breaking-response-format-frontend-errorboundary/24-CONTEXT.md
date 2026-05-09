# Phase 24: Breaking — Response Format & Frontend ErrorBoundary - Context

**Gathered:** 2026-05-09
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 24 breaks and unifies the API response format across all backend controllers, and introduces component-level React ErrorBoundaries with a unified Chinese error Toast system. This phase depends on Phase 23's DomainError infrastructure and delivers the user-facing error experience.

**Deliverables:**
- All API responses conform to `{code, message(中文), data, requestId}` format
- `response.Error(c, httpCode, domainErr)` extracts requestId from Gin context automatically
- Success responses also include requestId via a Gin middleware
- React components render inline error UI on failure (no full-page crash)
- API errors surface as Toast notifications with Chinese messages
</domain>

<decisions>
## Implementation Decisions

### Unified Response Format
- **D-01:** `response.Error(c, httpCode, domainErr)` — HTTP status code + DomainError，requestId 从 `c.Get("request_id")` 自动提取
- **D-02:** 四字段响应格式：`{code: HTTP状态码, message: 中文消息, data, requestId}`，不改变字段数量
- **D-03:** Success 响应的 requestId 通过 Gin 中间件自动注入（`After()` middleware 拦截所有 c.JSON 调用，注入 requestId），controller 无感知
- **D-04:** `code` 字段使用 HTTP 状态码（兼容现有前端 axios 逻辑），DomainError.Code 作为服务端日志/追踪字段，不出现在响应体

### ErrorBoundary Granularity
- **D-05:** 根级 ErrorBoundary 保留（最外层安全网），同时在组件级别细化隔离
- **D-06:** 组件级 ErrorBoundary：独立功能区（图表/列表/表单）各自捕获错误，内联降级渲染
- **D-07:** HOC/hook 封装：`useErrorBoundary()` hook + `<ErrorBoundary fallback={...}>` 统一组件模式
- **D-08:** 内联降级 UI：组件报错显示替代内容（中文错误提示 + Reset 按钮），不污染页面其他区域
- **D-09:** 错误恢复：仅 Reset 按钮手动重置，不做自动重试，避免重试风暴

### Toast Strategy
- **D-10:** 使用 Ant Design `message`（顶部居中），符合 ERR-FRONTEND-02 "不打断用户其他操作"
- **D-11:** Axios interceptor 统一处理：在 `api/client.ts` response interceptor 中 catch API 错误，调用 `message.error()`
- **D-12:** 首次失败即显示 Toast，不等 react-query 重试耗尽（减少用户等待）
- **D-13:** Toast 内容直接使用 `response.data.message`（后端已翻译好的中文），无需前端映射表

### Error Code Mapping
- **D-14:** 前端不维护独立 error code → 中文映射表，直接使用 API 响应中的 `message` 字段
- **D-15:** 理由：Phase 23 已建立 DomainError 中文消息体系，后端响应的 message 已是最终用户可见内容
- **D-16:** React ErrorBoundary 捕获的非 API 错误，显示 `error.message` 的中文回退

### Claude's Discretion
- Toast 全局拦截器方案由 Claude 推荐：Axios interceptor 拦截 API 错误后 re-throw，供 react-query 继续处理（重试/error 状态），同时显示 Toast 避免二次提示
- ErrorBoundary HOC/hook 封装模式由 Claude 推荐：比直接修改各组件更清晰，错误状态抽到 hook，页面组件只负责渲染 fallback
- Toast 内容来源由 Claude 推荐：直接用 `response.data.message`，Phase 23 的 DomainError 系统已是翻译层，前端无需重复映射

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase 23 Context (Foundation)
- `.planning/phases/23-foundation-error-infrastructure/23-CONTEXT.md` — Phase 23 decisions (DomainError struct, request ID middleware, D-17 controller改造)
- `pkg/errors/request_id.go` — Request ID middleware (Phase 23) — stores `request_id` in Gin context via `c.Set("request_id", id)`
- `pkg/errors/domain_error.go` — DomainError type with Code/Message/Layer/Cause/RequestID fields
- `pkg/response/response.go` — Current response helpers to be modified in Phase 24

### Requirements
- `.planning/ROADMAP.md` §Phase 24 — Phase 24 goal, success criteria, dependency chain
- `.planning/REQUIREMENTS.md` §ERR-FOUNDATION-04, ERR-FRONTEND-01, ERR-FRONTEND-02, ERR-FRONTEND-03 — specific requirement definitions

### Frontend Code
- `frontend/src/App.tsx` — Current root ErrorBoundary wrapper location
- `frontend/src/components/ErrorBoundary.tsx` — Existing ErrorBoundary implementation to be enhanced
- `frontend/src/api/client.ts` — Axios client with existing interceptors (Phase 24 adds error Toast interceptor)

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `ErrorBoundary.tsx`: Existing class component with `getDerivedStateFromError` + `componentDidCatch` pattern — can be refactored into HOC/hook
- `api/client.ts`: Existing Axios interceptors for auth/401 refresh — Phase 24 adds error Toast interceptor alongside existing interceptors
- `Ant Design Result`: Used in current ErrorBoundary for full-page error display — for component-level inline fallback, a lighter custom UI is preferred

### Established Patterns
- Ant Design `message` API: `message.error(content, duration)` — already in use for auth 401 redirects
- Axios interceptor chain: request interceptor (attach token) → response interceptor (401 refresh + k8s 404 handling) — Phase 24 adds error Toast response interceptor
- react-query: `useQuery` with `retry: 1` default — error state exposed to components

### Integration Points
- `pkg/response/response.go`: Modify `Error()` to accept DomainError + inject requestId from context
- `routes/router.go`: Add After middleware for Success response requestId injection
- `frontend/src/App.tsx`: Refactor ErrorBoundary to HOC/hook pattern while keeping root wrapper

</codebase_context>

<specifics>
## Specific Ideas

- ErrorBoundary HOC: `const withErrorBoundary = (Component, fallback) => { ... }` — fallback 可接受 `{error, reset}` props
- Axios Toast interceptor: 在 `api.interceptors.response.use` 的 error handler 中调用 `message.error(response.data.message)`，然后 `return Promise.reject(error)` 让 react-query 继续处理
- Success 中间件: `func SuccessResponseMiddleware() gin.HandlerFunc` 在 `c.Next()` 之后检查 response body 并注入 requestId
- Inline fallback UI: 轻量 div + 中文错误信息 + Reset Button，不使用 Ant Design Result（全页级组件）

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 24-Breaking — Response Format & Frontend ErrorBoundary*
*Context gathered: 2026-05-09*
