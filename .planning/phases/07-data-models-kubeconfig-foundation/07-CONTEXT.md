# Phase 7: Data Models + Kubeconfig Foundation - Context

**Gathered:** 2026-04-27
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 7 delivers: K8sCluster 数据模型、kubeconfig 解析与加密存储、集群连通性测试、ClusterRegistry 多集群管理机制。前端为每个 K8s 页面提供集群选择器下拉菜单。

</domain>

<decisions>
## Implementation Decisions

### Kubeconfig 解析与存储
- **D-01:** 解析 kubeconfig 文件，提取 clusters/users/contexts 关键字段存入 DB
  - 理由：结构化存储便于后续查询和展示（如显示集群 API Server 版本）
- **D-02:** kubeconfig 中所有 context 都导入为独立集群记录
  - 理由：一个文件可能包含多个集群（test/prod），用户需要分别管理
- **D-03:** kubeconfig 中的敏感字段（certificate-authority-data、client-certificate-data、client-key-data）使用 AES-256-GCM 加密存储
  - 理由：与 Phase 3 SSH 凭证加密保持一致
- **D-04:** Kubeconfig 原始文件不上传，用户粘贴 kubeconfig 内容

### 多集群 Clientset 管理
- **D-05:** 使用 ClusterRegistry 模式管理多集群 Clientset
  - 理由：client-go 官方推荐方案，支持动态注册和注销集群
  - 参考 STATE.md 决策："ClusterRegistry模式"

### 集群选择器设计
- **D-06:** 每个 K8s 页面维护自己的本地状态存储当前选中集群
  - 理由：简单，无需跨页面同步
- **D-07:** 在 K8s 相关页面顶部放置集群下拉选择器
  - 理由：用户一眼可见当前操作的集群，可快速切换
  - 下拉列表显示集群名称和标签

### 集群连通性测试
- **D-08:** 添加集群时立即测试 API Server 连通性
  - 理由：即时反馈，发现配置错误
- **D-09:** 测试失败仍允许保存集群记录，标记为"离线"状态
  - 理由：内网集群可能暂时不可达，用户需要先记录配置
- **D-10:** 用户可随时重新触发连通性测试

### RBAC 权限控制
- **D-11:** 通过 Casbin RBAC 控制集群资源可见性（SEC-02）
  - 理由：与现有 JWT + Casbin 认证体系一致
  - 集群资源的权限需要在 casbin_policies 中定义

### Claude's Discretion
- 数据库表的具体索引设计
- API 路由结构（CRUD endpoints）
- 测试超时时间和重试策略
- 离线状态的前端展示样式（灰色标签 vs 红色警告）

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Patterns
- `.planning/phases/03-data-models-encryption-foundation/03-CONTEXT.md` — AES-256-GCM 加密模式（AES_KEY 环境变量）
- `.planning/phases/06-frontend-integration/06-CONTEXT.md` — 前端模式（TanStack Query + Zustand）

### Requirements
- `.planning/REQUIREMENTS.md` §CLUSTER — CLUSTER-01~05
- `.planning/REQUIREMENTS.md` §SEC — SEC-01~02

### State
- `.planning/STATE.md` §Accumulated Context — "ClusterRegistry模式" 决策

### Models & Services
- `models/credential.go` — 参考加密字段处理模式（json:"-" 永不暴露）
- `models/host.go` — 参考主机-凭证关联模型设计

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `models/credential.go` — Secret 字段加密存储模式，JSON 永不暴露
- `services/credential_svc.go` — 加密/解密服务调用模式

### Established Patterns
- AES-256-GCM：环境变量 `AES_KEY` 提供 32 字节密钥
- GORM + MySQL：软删除字段 `DeletedAt gorm.DeletedAt`
- camelCase API 字段名

### Integration Points
- Phase 8: ClusterRegistry 会被用于创建各资源的 Typed Client
- Phase 8: 集群选择器下拉菜单在页面顶部，每个页面独立

</codebase_context>

<specifics>
## Specific Ideas

- 集群列表显示：名称、标签、API Server 地址、状态（在线/离线）
- 每个集群可设置名称（如 "生产集群"）和标签（如 env=prod, region=us-east）
- 离线集群显示为灰色，用户可重新测试连接

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 07-data-models-kubeconfig-foundation*
*Context gathered: 2026-04-27*
