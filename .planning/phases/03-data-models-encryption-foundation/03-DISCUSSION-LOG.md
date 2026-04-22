# Phase 3: Data Models & Encryption Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-22
**Phase:** 3-data-models-encryption-foundation
**Areas discussed:** 加密密钥管理, 凭证模型, 主机关联, 连接测试行为, 脚本存储, 解释器白名单

---

## 加密密钥管理

| Option | Description | Selected |
|--------|-------------|----------|
| 环境变量 | AES_KEY 环境变量，K8s 下挂载 Secret | ✓ |
| 配置文件 | 写在 config.yaml，服务器文件权限需保护 | |
| K8s Secret | 通过 volume 挂载，适合 K8s 部署 | |
| KMS | 云服务商 KMS，安全性最高但配置复杂 | |

**User's choice:** 环境变量
**Notes:** 用户表示理解是"管理者添加密钥信息存储到存储库"，澄清后选择环境变量方式

---

## 凭证模型

| Option | Description | Selected |
|--------|-------------|----------|
| 统一表 + type 区分 | credentials 表，type='password' 或 'private_key'，共享基础字段 | ✓ |
| 独立的两张表 | password_credentials 和 ssh_key_credentials 分开 | |

**User's choice:** 统一表 + type 区分

---

## 主机的凭证关联

| Option | Description | Selected |
|--------|-------------|----------|
| 一个默认凭证 | 每台主机设置一个默认凭证，简单明确 | |
| 多个凭证 | 支持多个凭证（按优先级），更灵活但复杂度增加 | ✓ |

**User's choice:** 多个凭证（多对多，含优先级）

---

## 连接测试行为

| Option | Description | Selected |
|--------|-------------|----------|
| 同步 + 超时控制 | 同步测试，带 10-30 秒超时，简单可靠 | ✓ (single) |
| 异步任务队列 | 异步提交，轮询状态，适合批量测试 | ✓ (batch) |

**User's choice:** 同时支持单个和批量测试
- 单个：同步 + 超时
- 批量：异步 + 并发控制

---

## 批量测试并发数

| Option | Description | Selected |
|--------|-------------|----------|
| 5 个并发（推荐） | 默认 5 个并发，平衡速度和服务器压力 | |
| 3 个并发 | 更保守，适合生产环境 | |
| 10 个并发 | 更快，适合内网/高配服务器 | |
| 可配置 | 通过配置文件设置默认并发数 | ✓ |

**User's choice:** 可配置

---

## 脚本存储大小限制

| Option | Description | Selected |
|--------|-------------|----------|
| 64KB（推荐） | 大多数运维脚本足够，适合 DB 存储 | ✓ |
| 无限制 | 不做限制，大脚本可能影响 DB 性能 | |
| 1MB | 更宽松，但建议大脚本存对象存储 | |

**User's choice:** 64KB

---

## 脚本解释器白名单

| Option | Description | Selected |
|--------|-------------|----------|
| bash, sh, python3（推荐） | 满足大多数运维场景 | ✓ |
| 仅 bash + python3 | 去掉 sh，统一风格 | |
| bash, sh, python3, perl | 增加 perl 支持 | |

**User's choice:** bash, sh, python3

---

## Claude's Discretion

- AES-256-GCM 实现细节
- 数据库表的具体索引设计
- API 路由结构
- 连接测试超时后的错误处理细节

## Deferred Ideas

- 脚本参数定义（SCRIPT-04）→ Phase 6 或 v2
- 脚本版本管理 → v2
- 凭证轮转/过期 → v2
