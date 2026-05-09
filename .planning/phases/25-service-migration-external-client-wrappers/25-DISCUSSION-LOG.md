# Phase 25: Service Migration — External Client Wrappers - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-09
**Phase:** 25-Service Migration — External Client Wrappers
**Areas discussed:** 统一错误归一化入口, Context超时传递, K8s错误识别, Prometheus context支持, Redis错误处理, GORM错误处理

---

## 统一错误归一化入口

| Option | Description | Selected |
|--------|-------------|----------|
| 单入口分支 | NormalizeError(err, clientType) 内部用type switch分发 | |
| 每client独立函数 | NormalizeK8sError / NormalizeDBError / NormalizePrometheusError 分立 | |
| 分层入口 | 按层分：NormalizeK8sError / NormalizeGORMError / NormalizeNetworkError | ✓ |

**User's choice:** 分层入口
**Notes:** 用户选择分层设计，职责清晰且易于扩展

---

## Context超时传递方式

| Option | Description | Selected |
|--------|-------------|----------|
| 方法签名传ctx | WorkloadService等方法加 ctx context.Context 参数，从controller层传入 | ✓ |
| 从gin.Context提取 | Service内部通过 c.Request.Context() 获取context，无需改方法签名 | |
| 超时固定5-10s | 在service内部用5-10s的子context，不传递request deadline | |

**User's choice:** 方法签名传ctx
**Notes:** 符合ERR-ISOLATION-03要求，支持请求级别的超时控制

---

## K8s client-go错误识别

| Option | Description | Selected |
|--------|-------------|----------|
| k8s.io/apimachinery/pkg/api/errors | 官方标准库，IsAlreadyExists/IsNotFound/IsForbidden/IsTimeout 等函数 | |
| errors.Is / errors.As 链式检查 | 用标准errors包链式检查，Wrap后保留原错误链 | |
| 混用两者 | k8serr用于判断，errors.Is用于链式包装，各取所长 | ✓ |

**User's choice:** 混用两者
**Notes:** 各取所长，k8serr用于判断错误类型，errors.Is用于链式包装

---

## Prometheus HTTP Client Context支持

| Option | Description | Selected |
|--------|-------------|----------|
| 改造http.Client支持ctx | 将 c.client.Get(url) 改为 c.client.Do(req.WithContext(ctx)) | ✓ |
| 换用go-resty | resty v2天然支持context，但引入新依赖 | |
| context注入到URL query | Prometheus HTTP API本身不支持cancel via context | |

**User's choice:** 你决定
**Notes:** 按照项目最佳设计

---

## Redis错误归一化

| Option | Description | Selected |
|--------|-------------|----------|
| go-redis v9 context支持 | go-redis v9所有操作天然支持context.Context，err自动分类 | |
| 复用现有NormalizeError | Redis/Prometheus/SSH都是网络超时错误，共用NetworkError归一化逻辑 | ✓ |
| 独立Redis包装器 | 单独封装RedisErrorWrapper，捕获连接超时/读写超时/执行错误 | |

**User's choice:** 你决定
**Notes:** 按照项目最佳设计

---

## GORM错误识别和归一化

| Option | Description | Selected |
|--------|-------------|----------|
| 按错误类型分发 | RecordNotFound→ERR_NOT_FOUND, UniqueViolation→ERR_CONFLICT, ForeignKeyViolation→ERR_BAD_REQUEST | ✓ |
| 统一包装为DB错误 | 所有GORM错误统一用 ERR_DB_* 前缀，具体子类型放Message | |
| 按业务映射 | 根据业务场景映射（如创建用户时UniqueViolation→友好的用户名冲突提示） | |

**User's choice:** 你决定
**Notes:** 按照项目最佳设计

---

## Claude's Discretion

以下领域用户选择"你决定"，Claude采纳最佳设计：
1. Prometheus context支持：改造现有http.Client支持context，避免引入resty新依赖
2. Redis错误处理：复用NormalizeNetworkError（Prometheus/SSH/Redis共用），简化代码
3. GORM错误处理：按错误类型分发（RecordNotFound/Unique/FK），用户体验最佳

## Deferred Ideas

无 — 讨论保持在phase范围内

---
