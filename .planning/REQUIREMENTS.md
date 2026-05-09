# v2.0 Requirements — 全链路错误追踪与结构化日志

**Milestone:** v2.0
**Created:** 2026-05-08
**Status:** Active

---

## Active Requirements

### [ERR-FOUNDATION] 错误基础设施

- [ ] **ERR-FOUNDATION-01**: Request ID 中间件 — 每个请求生成 UUID，存入 context 和 response header `X-Request-ID`
- [ ] **ERR-FOUNDATION-02**: DomainError 类型 — 自定义错误类型，含 Code/Message(中文)/Layer/Cause/RequestID，实现 `Unwrap()`
- [ ] **ERR-FOUNDATION-03**: 中文错误消息字典 — 错误码到中文解释的映射表，外部 client 错误全部归一化为中文用户消息
- [ ] **ERR-FOUNDATION-04**: 统一 API 响应格式 — 所有响应 `{code, message(中文), data, requestId}`，controller 层不再直接暴露 `err.Error()`
- [ ] **ERR-FOUNDATION-05**: Zap 结构化日志增强 — 日志含 caller/func/line + request ID + 操作轨迹 + 耗时，所有 service/repository 层调用携带 request ID
- [ ] **ERR-FOUNDATION-06**: 错误码规范 — 错误码格式 `ERR_CATEGORY_SUBDOMAIN_CODE`，如 `ERR_K8S_DEPLOYMENT_NOT_FOUND`

### [ERR-EXTERNAL] 外部 Client 错误归一化

- [x] **ERR-EXTERNAL-01**: K8s 错误归一化 — client-go 错误映射到 DomainError + 中文消息（ResourceNotFound/Forbidden/Timeout 等）
- [x] **ERR-EXTERNAL-02**: DB/GORM 错误归一化 — GORM 错误（RecordNotFound/UniqueViolation/ForeignKeyViolation）映射到 DomainError + 中文消息
- [x] **ERR-EXTERNAL-03**: Prometheus 错误归一化 — prometheus API 错误映射到 DomainError + 中文消息（QueryError/Timeout/ConnectionFailed）
- [x] **ERR-EXTERNAL-04**: SSH 错误归一化 — SSH 连接/认证/超时错误映射到 DomainError + 中文消息
- [x] **ERR-EXTERNAL-05**: Redis 错误归一化 — Redis 超时/连接/执行错误映射到 DomainError + 中文消息

### [ERR-ISOLATION] 故障隔离

- [ ] **ERR-ISOLATION-01**: Panic Recovery 增强 — panic 捕获后写结构化日志（含 request ID）+ 返回中文错误 JSON，不污染其他请求
- [ ] **ERR-ISOLATION-02**: 局部错误不扩散 — 单一 API 报错（如 K8s 超时）不影响同菜单下其他接口正常返回
- [ ] **ERR-ISOLATION-03**: Context 超时传递 — service 层调用外部 client 时传递 request deadline，不使用 `context.Background()`
- [ ] **ERR-ISOLATION-04**: 超时降级策略 — 外部 client 超时时返回部分数据（如列表页返回已加载数据）+ 错误提示，而非整页报错

### [ERR-FRONTEND] 前端错误处理

- [ ] **ERR-FRONTEND-01**: React ErrorBoundary — 局部组件（菜单/页面级）报错不影响其他组件正常渲染
- [ ] **ERR-FRONTEND-02**: 全局错误 Toast — 捕获 API 错误后统一展示中文错误提示，不打断用户其他操作
- [ ] **ERR-FRONTEND-03**: 错误码国际化映射 — 前端根据 error code 显示对应中文提示（与后端中文错误字典对应）

---

## Future Requirements (Deferred)

- **ERR-FUTURE-01**: 错误追踪聚合（接入 Sentry 或类似服务）
- **ERR-FUTURE-02**: 结构化日志采样（高流量下避免日志爆炸）
- **ERR-FUTURE-03**: 告警规则触发 — 错误率超过阈值时通知
- **ERR-FUTURE-04**: 错误率统计看板

---

## Out of Scope

- **Circuit Breaker（断路器）** — v2.0 阶段暂不引入，当前规模（50-200用户）下 timeout + context 超时传递已足够
- **多语言 i18n 错误消息** — v2.0 仅支持中文错误返回，英文支持后续按需
- **前端错误上报后端聚合** — 暂不实现，前端 ErrorBoundary 仅做展示

---

## Traceability

| REQ-ID | Phase | Description |
|--------|-------|-------------|
| ERR-FOUNDATION-01 | Phase 23 | Request ID 中间件 |
| ERR-FOUNDATION-02 | Phase 23 | DomainError 类型 |
| ERR-FOUNDATION-03 | Phase 23 | 中文错误消息字典 |
| ERR-FOUNDATION-04 | Phase 24 | 统一 API 响应格式 |
| ERR-FOUNDATION-05 | Phase 23 | Zap 结构化日志增强 |
| ERR-FOUNDATION-06 | Phase 23 | 错误码规范 |
| ERR-EXTERNAL-01 | Phase 25 | K8s 错误归一化 |
| ERR-EXTERNAL-02 | Phase 25 | DB/GORM 错误归一化 |
| ERR-EXTERNAL-03 | Phase 25 | Prometheus 错误归一化 |
| ERR-EXTERNAL-04 | Phase 25 | SSH 错误归一化 |
| ERR-EXTERNAL-05 | Phase 25 | Redis 错误归一化 |
| ERR-ISOLATION-01 | Phase 23 | Panic Recovery 增强 |
| ERR-ISOLATION-02 | Phase 26 | 局部错误不扩散 |
| ERR-ISOLATION-03 | Phase 25 | Context 超时传递 |
| ERR-ISOLATION-04 | Phase 26 | 超时降级策略 |
| ERR-FRONTEND-01 | Phase 24 | React ErrorBoundary |
| ERR-FRONTEND-02 | Phase 24 | 全局错误 Toast |
| ERR-FRONTEND-03 | Phase 24 | 错误码国际化映射 |

---

## Requirement Quality Checklist

- [x] **Specific and testable:** 每条需求可验证（如"返回 X-Request-ID header"）
- [x] **User-centric:** 所有 API 错误消息为中文，面向运维人员可读
- [x] **Atomic:** 每条需求单一职责（如"Panic 不扩散"独立于"中文错误字典"）
- [x] **Independent:** 需求间最小依赖（Phase 内部顺序已通过 ERR-FOUNDATION 前置保证）

---

*Requirements defined: 2026-05-08*
*Total active requirements: 17*
