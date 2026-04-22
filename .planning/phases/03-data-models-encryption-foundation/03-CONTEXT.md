# Phase 3: Data Models & Encryption Foundation - Context

**Gathered:** 2026-04-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 3 delivers: SSH 凭证加密存储（密码/私钥）、主机管理（关联凭证）、脚本管理（数据库存储）。为 Phase 4 的 SSH 执行和 Phase 5 的执行引擎奠定数据层基础。

</domain>

<decisions>
## Implementation Decisions

### 加密密钥管理
- **D-01:** AES-256-GCM 主密钥通过环境变量 `AES_KEY` 提供
  - 理由：环境变量符合 12-factor app，K8s 下通过 Secret volume 挂载即可
  - 密钥格式：32 字节（256-bit），base64 编码或 hex 编码

### 凭证模型
- **D-02:** 凭证使用统一表 + type 字段区分
  - `type='password'` — 密码凭证（用户名 + 加密密码）
  - `type='private_key'` — 私钥凭证（用户名 + 加密私钥内容）
  - 理由：共享基础字段，查询管理更简单
- **D-03:** 凭证可被多个主机共享（多对多关系）
  - 理由：同一凭证（如 root 密码）可能用于多台主机

### 主机-凭证关联
- **D-04:** 主机可关联多个凭证（多对多，含优先级字段 priority）
  - 理由：不同主机可能使用不同端口或认证方式，需支持多个凭证

### 连接测试行为
- **D-05:** 单台主机测试：同步 + 超时控制（默认 30 秒）
  - 理由：即时反馈，简单可靠
- **D-06:** 批量主机测试：异步任务 + 可配置并发数
  - 并发数通过配置文件设置，默认 5 个并发
  - 理由：避免 SSH 连接数过多压垮服务器
  - 建议：可配置项放在 `config.yaml` 的 `ssh.maxConcurrency` 字段

### 脚本存储
- **D-07:** 脚本内容存储到数据库 TEXT 字段
- **D-08:** 脚本大小限制 64KB，超出返回错误
  - 理由：大多数运维脚本 < 64KB，大脚本建议存对象存储
- **D-09:** 脚本解释器白名单: `bash`, `sh`, `python3`
  - 理由：覆盖大多数运维场景，白名单确保安全

### Claude's Discretion
- AES-256-GCM 实现细节（nonce 生成、GCM 模式参数）
- 数据库表的具体索引设计
- API 路由结构（CRUD endpoints）
- 连接测试超时后的错误处理细节

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase Context
- `.planning/ROADMAP.md` §Phase 3 — Phase 3 goal, success criteria, requirements CRED-01~04, HOST-01~04, SCRIPT-01~03
- `.planning/STATE.md` §Accumulated Context — Prior decisions including "AES-256-GCM加密" from v1.1 Phase 3

### Prior Phase Patterns
- `.planning/phases/02-core-platform-production/02-CONTEXT.md` — Established patterns: Gin + GORM + React + Ant Design

### Requirements
- `.planning/REQUIREMENTS.md` — SSH 凭证、主机、脚本相关需求

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `models/server.go` — 现有 Server 模型，可参考结构风格
- `models/init.go` — AutoMigrate 配置，新模型加入此处
- `pkg/response/response.go` — 统一响应格式 `{code, message, data}`
- `config/config.go` — 配置结构，可添加 SSH/加密相关配置项

### Established Patterns
- GORM + MySQL：模型定义风格、软删除、JSON 字段
- 分层架构：controller/service/model（参考 Phase 1/2）

### Integration Points
- Phase 4: 主机和凭证模型被 SSH Client Service 使用
- Phase 4: 脚本模型被 Execution Engine 使用
- Phase 5: WebSocket 日志需要 execution_id 关联脚本和主机

</code_context>

<specifics>
## Specific Ideas

- SSH 私钥内容不可见：API 返回时不包含私钥明文/密文
- 凭证列表显示名称和类型，不显示敏感内容
- 主机标签用于分组筛选（参考 Phase 2 资产管理）

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 脚本参数定义（SCRIPT-04）→ Phase 6 或 v2
- 脚本版本管理 → v2
- 凭证轮转/过期 → v2

</deferred>

---

*Phase: 03-data-models-encryption-foundation*
*Context gathered: 2026-04-22*
