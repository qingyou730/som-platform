# Phase 29: Prometheus 告警规则 - Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

## Phase Boundary

用户可以查看、创建、编辑、删除 Prometheus 告警规则。创建/编辑时 PromQL 表达式需通过 Prometheus /api/v1/query 验证。规则变更通过 ConfigMap 挂载方式同步到 Prometheus server（写入 rule files + reload）。

## Implementation Decisions

### 告警规则数据模型 (AlertRule Model)

- **D-01:** AlertRule model 包含 description + annotations 字段，支持完整告警规则描述
- **D-02:** Labels 和 Annotations 使用 **JSON 列存储**（TEXT/JSON 类型），参考 models/alert.go 的 StringArray 序列化方式
- **D-03:** 仅用 **enabled 布尔开关**控制规则是否激活，不需要完整审批流程（approval_status defer 到后续 phase）
- **D-04:** **for 字段可选**（允许 NULL 表示立即触发），支持多种时间格式预设（1m/5m/10m/30m/1h）

### PromQL 验证实现

- **D-05:** **前端即时 + 后端保存双验证**：用户输入时前端调用验证 API（防抖 debounce），保存时后端再次验证
- **D-06:** 通过 **Prometheus /api/v1/query API** 进行验证（limit=0 仅验证表达式可解析，不返回实际数据）
- **D-07:** **Prometheus 不可达时可选保存**：前端显示警告提示，用户可选择「仍要保存」或「取消」

### Prometheus 同步策略

- **D-08:** 规则变更后写入 **Prometheus rule files**（YAML 格式）
- **D-09:** Rule files 通过 **Kubernetes ConfigMap 挂载**方式存储，Prometheus 自动检测 ConfigMap 变更
- **D-10:** ConfigMap 更新后通过 **kubectl rollout restart** 或 **SIGHUP** 触发 Prometheus reload（具体触发方式待 planner 确定）

### UI 列表布局

- **D-11:** 告警规则列表使用 **Table + 详情抽屉**（Drawer）展示，参考 Kubernetes 列表页风格
- **D-12:** 创建/编辑使用 **新页面路由**（/alerts/new、/alerts/:id/edit），不在抽屉内编辑
- **D-13:** 规则状态（enabled/disabled）和 severity 级别使用 **Tag 标签**展示，颜色区分 critical/warning/info

## Canonical References

Downstream agents MUST read these before planning or implementing.

### Project Standards
- `.planning/ROADMAP.md` § Phase 29 — ALERT-01~ALERT-08 requirements
- `.planning/REQUIREMENTS.md` §3 — Prometheus 告警规则 (ALERT-01~ALERT-08)
- `.planning/STATE.md` — Phase 29 当前状态，Accumulated Context
- `.planning/phases/28-dashboard-enhancement/28-CONTEXT.md` — Redis 缓存模式参考

### Backend Patterns
- `models/alert.go` — 现有 Alert model（Alertmanager 实例），AlertRule 是不同的概念
- `services/alert_service.go` — 现有 AlertService（webhook 处理），AlertRuleService 需新建
- `services/prometheus_config_svc.go` — PrometheusConfigService，读取 Prometheus 连接配置
- `routes/monitoring.go` — 现有 monitoring 路由组，AlertRule 路由可参考注册方式

### Frontend Patterns
- `frontend/src/pages/Monitoring/index.tsx` — 现有监控看板，PromQL 查询面板参考
- `frontend/src/api/prometheusConfig.ts` — API client 模式参考
- `frontend/src/pages/Kubernetes/` — K8s 列表页 Table + 详情抽屉模式

### No external specs — requirements fully captured in decisions above

## Existing Code Insights

### Reusable Assets
- **models/alert.go StringArray**: JSON 序列化/反序列化模式，可直接复用给 AlertRule labels/annotations
- **services/prometheus_config_svc.go**: Prometheus 连接配置读取，可复用到 AlertRule 的 Prometheus API 调用
- **frontend/src/pages/Monitoring/index.tsx**: PromQL 查询面板和 MetricCard 组件

### Established Patterns
- **Table + Drawer**: Kubernetes 列表页使用 Table + 详情抽屉，AlertRule 列表复用同一模式
- **TanStack Query**: Phase 28 已使用 refetchInterval，AlertRule 列表可复用轮询模式
- **Response format**: `{code, message, data}` 统一格式

### Integration Points
- **Backend route**: `routes/router.go` 中注册新的 `/api/alerts/*` 路由组
- **Frontend route**: `App.tsx` 中添加 `/alerts/new` 和 `/alerts/:id/edit` 路由
- **Prometheus config**: AlertRuleService 需读取 PrometheusConfig 获取 Prometheus URL

## Specific Ideas

- AlertRule model 参考 Prometheus 原生 rule_groups 格式，字段命名尽量对齐 Prometheus 术语
- PromQL 验证时用 `?query=` 参数，limit=0 只验证不返回数据，减少网络开销
- ConfigMap 的 rule files 可以按 environment 分组（dev/staging/prod 各有独立 ConfigMap）

## Deferred Ideas

- **告警规则审批流程**（approval_status + approved_by 字段）：用户选择了仅 enabled 开关，完整审批流程 defer 到后续 phase
- **告警规则预览/测试**：ROADMAP.md 明确标注为 out of scope，复杂度高，后续 phase 再考虑
- **Prometheus reload 触发机制**：SIGHUP vs kubectl rollout restart vs Prometheus API reload，确认具体方案待 planner 调研

---

*Phase: 29-Prometheus*
*Context gathered: 2026-05-11*
