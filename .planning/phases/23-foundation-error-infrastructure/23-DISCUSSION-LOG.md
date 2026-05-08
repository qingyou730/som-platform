# Phase 23: Foundation — Error Infrastructure - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-08
**Phase:** 23-Foundation — Error Infrastructure
**Areas discussed:** Request ID propagation, DomainError struct design, Chinese error dictionary + Zap logger enhancement, Panic Recovery mechanism, Error code format, pkg/errors package organization

---

## Area 1: Request ID Propagation

| Option | Description | Selected |
|--------|-------------|----------|
| Gin context + Context 透传（推荐） | c.Set("request_id", id) 然后通过 context.WithValue 传进 service 层，最符合 Go idiom，测试友好 | ✓ |
| 只存 Gin Context | 只存 c.Set/Get，不进 context.Context — service 层需要显式传参 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** Gin context + Context 透传（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| middleware 包定义（推荐） | type RequestIDKey struct{} — middleware 包已有其他中间件定义，有先例 | |
| pkg/errors 包定义 | 独立 errors 包 — Phase 23 会新建 DomainError，放在同包统一管理 | ✓ |
| 字符串常量 | 简单直接 — "request_id"，不做类型封装 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** pkg/errors 包定义
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| routes.Setup() 内（推荐） | 与 Recovery/Cors 等其他中间件同处，main.go 保持干净 | |
| main.go gin.New() 后立即注册 | 最早生效，logger 等初始化更早 — 当前日志没有 request ID，早注册有意义 | ✓ |
| 你决定 | 让 planner 决定 | |

**User's choice:** main.go gin.New() 后立即注册
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| X-Request-ID（推荐） | RFC 标准，AWS/GKE 等通用，便于日志聚合工具对接 | ✓ |
| X-Request-Id | Gin 社区常见，风格偏小写 | |
| Request-Id | 简洁但非标准 | |

**User's choice:** X-Request-ID（推荐）
**Notes:** —

---

## Area 2: DomainError Struct Design

| Option | Description | Selected |
|--------|-------------|----------|
| 4字段（推荐） | Code + Message + Layer + Cause — RequestID 通过 context 获取，不重复存储 | |
| 5字段（显式存储） | 额外存 RequestID — 日志打印时无需再查 context，但每层调用都要传递 | ✓ |
| 6字段（可扩展） | 加 Details map[string]any — 存储额外调试信息（如 resource name、query params） | |
| 你决定 | 让 planner 决定 | |

**User's choice:** 5字段（显式存储）— 用户表示"更方便定位问题的方式用哪种好点"，确认 5字段
**Notes:** 用户表示希望更方便定位问题，所以选择显式存储 RequestID

| Option | Description | Selected |
|--------|-------------|----------|
| 4层枚举（推荐） | Handler / Service / Repository / External — 精确对应调用栈每层 | ✓ |
| 3层枚举 | Presentation / Business / Data — 粒度粗一些，与传统三层架构对应 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** 4层枚举（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| Unwrap() 返回 Cause（推荐） | 实现 errors.Is/As 支持，包装链完整保留，Phase 23 成功标准明确要求 | ✓ |
| Error() 返回 Message | 简单直接，但无法使用 errors.Is/As，违背 Phase 23 需求 | |
| Unwrap() + Verbose() | Error() = Message，Verbose() = 含调试信息，额外工作量 | |

**User's choice:** Unwrap() 返回 Cause（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| New + Wrap 分离（推荐） | New() 创建新错误，Wrap() 包装外部错误（传入 cause）— 职责清晰 | ✓ |
| 只有 New，Wrap 逻辑放外层 | 单一 New()，包装逻辑由调用方处理 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** New + Wrap 分离（推荐）
**Notes:** —

---

## Area 3: Chinese Error Message Dictionary + Zap Logger Enhancement

| Option | Description | Selected |
|--------|-------------|----------|
| Go map（推荐） | 代码内 map[string]string — 无外部依赖，编译时检查，Phase 25 填充具体 client 映射 | ✓ |
| YAML/JSON 文件 | 运行时加载 — 可热更新，但增加文件解析逻辑和部署复杂度 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** Go map（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| DomainError 直接存中文（推荐） | 构造 DomainError 时 Message 字段直接是"部署未找到"这样的中文字符串，字典只用于日志/调试场景 | ✓ |
| 存 Code，controller 层查字典 | DomainError 只有 Code，API 响应时通过 Code 查字典转中文 — 分离更彻底但多一次 lookup | |
| 你决定 | 让 planner 决定 | |

**User's choice:** DomainError 直接存中文（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| Context-aware wrapper（推荐） | logger.L().WithRequestID(ctx).Info(msg) — 每处调用传 ctx，wrapper 自动注入 request_id/caller/耗时，侵入性小 | ✓ |
| 修改现有 logger 实例 | 在 middleware 层给全局 logger 附加 context-attached fields — 有线程安全风险，不推荐 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** Context-aware wrapper（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| 修改 Zap config 启用（推荐） | zap.AddCaller() + AddCallerSkip(skip) — 配置层面解决，全链路生效 | ✓ |
| 只记录到 service 层 | 中间件层日志噪音多，只记录到 service 层调用点 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** 修改 Zap config 启用（推荐）
**Notes:** —

---

## Area 4: Panic Recovery Mechanism

| Option | Description | Selected |
|--------|-------------|----------|
| 直接修改 middleware/recovery.go（推荐） | 最小变更 — 增加 request ID 注入结构化日志，用 DomainError 返回 | |
| 新建 pkg/errors/recovery.go | 更模块化 — 独立 errors 包管理，recovery.go 专门处理 panic | ✓ |
| 你决定 | 让 planner 决定 | |

**User's choice:** 新建 pkg/errors/recovery.go
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| 500 Internal Server Error（推荐） | 标准 HTTP 语义，panic = 服务器内部错误，前端按 HTTP 状态码区分 | ✓ |
| 你决定 | 让 planner 决定 | |

**User's choice:** 500 Internal Server Error（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| 泛用中文 + error code（推荐） | "服务器内部错误" + ERR_INTERNAL_PANIC — 不暴露 panic 细节，前端可统一处理 | ✓ |
| 只返回泛用中文消息 | 纯中文消息，不含 error code — 简单但前端无法做细粒度处理 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** 泛用中文 + error code（推荐）
**Notes:** —

---

## Area 5: Error Code Format

**Notes:** 格式已在 Phase 23 成功标准中定义：`ERR_CATEGORY_SUBDOMAIN_CODE`（如 `ERR_K8S_DEPLOYMENT_NOT_FOUND`）。无需额外讨论。

---

## Area 6: pkg/errors Package Organization

| Option | Description | Selected |
|--------|-------------|----------|
| 多文件分离（推荐） | domain_error.go / errors_dict.go / recovery.go / request_id.go — 职责清晰，Phase 25/26 扩展方便 | ✓ |
| 两文件：errors.go + recovery.go | 中等粒度 — errors.go 含 DomainError+字典+Key，recovery.go 单独处理 | |
| 你决定 | 让 planner 决定 | |

**User's choice:** 多文件分离（推荐）
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| 只实现 error + Unwrap（推荐） | 最少介入，Phase 23 聚焦基础设施，后续按需扩展 | |
| 额外实现 fmt.Stringer | 详细格式化输出，方便调试 — 额外工作量有限，可考虑 | ✓ |
| 你决定 | 让 planner 决定 | |

**User's choice:** 额外实现 fmt.Stringer
**Notes:** —

| Option | Description | Selected |
|--------|-------------|----------|
| Phase 23 不改（推荐） | Phase 23 只建 DomainError 类型；Phase 24 统一响应格式时再改造 controller；Phase 25 具体 client 映射时迁移 service 层 | |
| Phase 23 同时改造 controller | 一次性完成，但 Phase 23 范围变大 | ✓ |
| 你决定 | 让 planner 决定 | |

**User's choice:** Phase 23 同时改造 controller
**Notes:** —

---

## Deferred Ideas

None — all discussed items were within Phase 23 scope.
