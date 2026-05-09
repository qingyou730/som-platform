# Phase 24: Breaking — Response Format & Frontend ErrorBoundary - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-09
**Phase:** 24-Breaking — Response Format & Frontend ErrorBoundary
**Areas discussed:** 响应格式细节, ErrorBoundary粒度, Toast策略, 错误码映射

---

## 响应格式细节

| Option | Description | Selected |
|--------|-------------|----------|
| response.Error(c, domainErr) | 从 c.Get("request_id") 自动提取 requestId，调用简洁 | ✓ |
| response.ErrorEx(c, code, msg, reqId) | 显式传 requestId，调用点需要从 c.Get("request_id") 提取后传入 | |
| Gin 中间件自动注入 | 中间件拦截所有响应，自动注入 requestId，controller 无感知 | |

**User's choice:** response.Error(c, domainErr) — 从 context 自动提取 requestId
**Notes:** 自动注入是针对 Success 的方案，Error 用 DomainError 参数传递

---

| Option | Description | Selected |
|--------|-------------|----------|
| Gin 中间件自动注入 | 所有 c.JSON 调用自动被拦截，注入 requestId 到响应体，controller 无感知 | ✓ |
| response.Success(c, data) | 沿用 Success helper，中间件只处理 Error 场景 | |

**User's choice:** Gin 中间件自动注入
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| response.Error(c, domainErr) | 只接受 DomainError，自动提取 code/message/layer/requestId，简化调用点 | |
| response.Error(c, httpCode, domainErr) | 接受 httpCode + DomainError，分离 HTTP 状态码和业务错误码，灵活性更强 | ✓ |

**User's choice:** response.Error(c, httpCode, domainErr) — 分离 HTTP 状态码和业务错误码
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| HTTP 状态码 | 与 HTTP status 一致，如 400/401/500，兼容现有前端 axios 逻辑 | |
| DomainError.Code | 业务错误码如 ERR_K8S_NOT_FOUND，与 HTTP status 解耦，需要前端适配 | |
| HTTP status + 业务码双码 | 保留 httpStatus 字段 + businessCode，需要扩展响应体结构 | ✓ |

**User's choice:** HTTP status + 业务码双码
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| 扩展响应结构 | {code: 业务码, httpStatus: HTTP状态码, message, data, requestId} — 五字段 | |
| code 用业务码 | {code: ERR_K8S_NOT_FOUND, httpStatus: 404, message, data, requestId} — code 改为字符串业务码 | |
| 维持 code=HTTP status | {code: 400, message, data, requestId} — code 继续用 HTTP 状态码 | ✓ |

**User's choice:** 维持 code=HTTP status
**Notes:** 最终决定：维持四字段格式，code 继续用 HTTP 状态码

---

## ErrorBoundary粒度

| Option | Description | Selected |
|--------|-------------|----------|
| 保持根级 | 继续包裹整个 App，全页报错简单直接，对用户体验影响大但实现简单 | |
| 菜单/页面级 | MainLayout/K8sLayout 级别报错隔离，单个菜单崩溃不影响其他菜单 | |
| 组件级细化 | 对独立功能区（图表区/列表区/表单区）分别设置 ErrorBoundary，细粒度隔离 | ✓ |

**User's choice:** 组件级细化
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| 内联降级 | 展示错误提示 + 操作按钮（如刷新、重试），组件区域显示替代内容而非整页崩溃 | ✓ |
| 替换渲染 | 直接替换为错误提示，Ant Design Result 组件展示中文错误信息 | |
| Toast 通知 | 仅显示 Toast/notification 提示，组件区域显示上次成功内容或空状态 | |

**User's choice:** 内联降级
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| 统一组件 | 一个 <ErrorBoundary fallback={...}> 组件，通过 props 控制 fallback 内容 | |
| 页面级专用 | 各页面定义自己的 fallback 内容（DashboardBoundary / K8sBoundary 等） | |
| HOC/hook 封装 | 错误状态抽到 hook，页面组件自己决定如何渲染错误状态（error → state → render） | ✓ |

**User's choice:** HOC/hook 封装
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| Reset 按钮 | 点击 Reset 按钮重置组件状态（调用 this.setState({hasError: false})），页面刷新重新挂载 | |
| 重试机制 | 自动重试（react-query retry）+ 手动 Reset 结合，临时网络抖动自动恢复 | |
| 保持崩溃状态 | 仅 Reset 按钮，不自动重试，避免重试风暴 | ✓ |

**User's choice:** 保持崩溃状态
**Notes:** -

---

## Toast策略

| Option | Description | Selected |
|--------|-------------|----------|
| message (顶部居中) | 轻量提示，2-3秒消失，适合操作反馈类提示（ERR-FRONTEND-02 的'不打断用户操作'） | ✓ |
| notification (右上角) | 可显示更多内容，可带图标，适合需要用户注意的错误 | |

**User's choice:** message (顶部居中)
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| Axios 全局拦截器 | 在 api/client.ts 的 response interceptor 统一 catch API 错误，用 message.error() 展示 | ✓ |
| TanStack Query errorBoundary | 利用 react-query 的 errorBoundary 机制，每个 query 错误自动冒泡到最近的 ErrorBoundary | |
| React ErrorBoundary 统一捕获 | 所有 API 错误 throw，ErrorBoundary 统一渲染，Toast 仅用于非边界错误 | |

**User's choice:** 你决定 (Axios 全局拦截器)
**Notes:** Claude 推荐：Axios interceptor 统一 catch API 错误后 re-throw，供 react-query 继续处理

---

| Option | Description | Selected |
|--------|-------------|----------|
| 首次失败即显示 | 第一次 API 失败即显示 Toast，适用于关键操作反馈 | ✓ |
| react-query 重试耗尽后 | 只在所有重试失败后显示 Toast，减少瞬时网络抖动触发的不必要提示 | |

**User's choice:** 首次失败即显示
**Notes:** -

---

| Option | Description | Selected |
|--------|-------------|----------|
| response.data.message | 直接使用后端返回的中文 message，即 ERR-FRONTEND-03 的'与后端错误字典一致' | ✓ |
| 前端映射表 | 前端根据 error code 查映射表得到中文提示，与后端 messages.go 可能不一致 | |
| 通用错误提示 | 网络错误/500 等用通用提示（如'网络异常，请稍后重试'），有具体 code 才用后端消息 | |

**User's choice:** 你决定 (response.data.message)
**Notes:** Claude 推荐：Phase 23 已建立 DomainError 翻译层，后端返回的 message 已是最终内容

---

| Option | Description | Selected |
|--------|-------------|----------|
| 纯运行时展示 | 直接用 response.message，无需映射表（代码最简，满足 95% 场景） | ✓ |
| 前端预校验错误 | 表单预校验在请求前触发，此时无 response.message，需要映射表 | |
| ErrorBoundary 错误 | React 渲染错误（非 API 错误），需前端独立错误码映射 | |

**User's choice:** 你决定 (纯运行时展示)
**Notes:** Claude 推荐：纯运行时展示，直接用 response.message

---

## 错误码映射

| Option | Description | Selected |
|--------|-------------|----------|
| 共享 Go → TS 代码生成 | 从 pkg/errors/messages.go 生成 TypeScript 常量/映射表，前端直接 import | |
| 直接用 API message | 后端响应的 message 字段已是中文，前端无需映射（主要场景） | ✓ |
| 前端独立映射表 | 前端维护独立的 error-code-to-cn 映射，手动同步风险大 | |

**User's choice:** 直接用 API message
**Notes:** 实际上用户选择后 Claude 确认了"纯运行时展示"的结论

---

## Claude's Discretion

- **Toast 全局拦截器方案**: 用户选择"你决定"，Claude 推荐 Axios interceptor + message.error() + re-throw，平衡 Toast 展示和 react-query 错误状态处理
- **ErrorBoundary HOC/hook 封装**: 用户选择"你决定"，Claude 推荐 `useErrorBoundary()` hook + 统一 `<ErrorBoundary>` 组件模式，比专用组件更灵活
- **Toast 内容来源**: 用户选择"你决定"，Claude 推荐直接用 `response.data.message`，Phase 23 的 DomainError 已是翻译层，前端无需维护映射表
- **错误码映射场景**: 用户选择"你决定"，Claude 推荐纯运行时展示，API 响应的 message 已是最终中文内容

## Deferred Ideas

无 — 所有讨论均保持在 Phase 24 范围内。
