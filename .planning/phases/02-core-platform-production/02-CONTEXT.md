# Phase 2: Core Platform & Production - Context

**Gathered:** 2026-04-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 2 delivers: Prometheus监控集成、告警管理、资产管理、Kubernetes部署支持。用户可在平台上查看基础设施指标、跳转Grafana详情、管理告警状态、管理服务器/服务资产，并支持Helm Chart部署到K8s环境。

</domain>

<decisions>
## Implementation Decisions

### 监控集成策略
- **D-01:** 前端可配置多环境Prometheus地址（dev/staging/prod）
- **D-02:** 后端代理转发Prometheus API请求，复用现有鉴权机制
- **D-03:** Grafana集成采用跳转 + iframe内嵌两种方式并行

### 实时推送
- **D-04:** 监控数据实时更新使用SSE (Server-Sent Events)
  - 理由：监控推送单向场景，SSE比WebSocket简单，与HTTP基础设施兼容

### 告警状态管理
- **D-05:** 告警确认/处理状态后端持久化到MySQL
  - 理由：跨用户共享状态，刷新不丢失

### 资产数据模型
- **D-06:** 采用分离模型
  - servers表：服务器资产（IP、主机名、状态、所属机房）
  - services表：服务资产（服务名、类型、端口、依赖服务器）
- **D-07:** 资产支持分组/标签管理

### K8s 部署
- **D-08:** 使用Helm Chart进行Kubernetes部署
  - 理由：模板化能力强，社区活跃，版本管理方便

### Claude's Discretion
- 具体的Prometheus指标查询语法由研究阶段确定
- SSE连接管理细节由规划阶段设计
- Helm Chart具体values.yaml结构由实现阶段确定

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` — v1 requirements for MON-01~05, ASSET-01~04, SYS-05
- `.planning/ROADMAP.md` §Phase 2 — Phase 2 goal, success criteria, requirements mapping

### Phase 1 Context (established patterns)
- `.planning/phases/01-foundation-auth/` — Phase 1实现了认证授权、审计日志、阿里云风格UI
- Phase 1 established patterns: 后端Gin框架、前端React+TailwindCSS+Ant Design、响应格式{code,message,data}

### Architecture Patterns
- `.planning/research/ARCHITECTURE.md` — 系统架构设计
- `.planning/research/STACK.md` — 技术栈选型

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `frontend/src/api/client.ts` — API客户端，可复用为Prometheus代理调用
- `frontend/src/stores/authStore.ts` — Zustand状态管理，可参考实时数据store设计
- `middleware/jwt.go` — JWT鉴权中间件，Prometheus代理需要相同鉴权
- `pkg/response/response.go` — 统一响应格式，可复用

### Established Patterns
- 后端：Gin + GORM + 分层架构（controller/service/model）
- 前端：React + TailwindCSS + Ant Design + TanStack Query
- API响应：{code, message, data} 格式

### Integration Points
- 后端需新增：Prometheus代理API、告警CRUD、服务器CRUD、服务CRUD、SSE端点
- 前端需新增：监控看板页面、告警管理页面、资产管理页面
- 路由：新增 /monitoring, /alerts, /assets 路由组

</code_context>

<specifics>
## Specific Ideas

- 监控看板布局参考阿里云云监控控制台风格
- 告警列表支持按状态（活跃/确认/已处理）筛选
- 资产列表支持按标签分组筛选
- SSE使用场景：告警实时推送、监控指标定期刷新

</specifics>

<deferred>
## Deferred Ideas

### Reviewed Todos (not folded)
- 无

### Scope Creep Redirected
- CI/CD集成（Jenkins） → 属于v2范围，记录在REQUIREMENTS.md v2 Requirements
- 审批工作流（企微） → 属于v2范围

</deferred>

---

*Phase: 02-core-platform-production*
*Context gathered: 2026-04-21*
