# Feature Research

**Domain:** 运维平台 v2.1 功能增强
**Researched:** 2026-05-09
**Confidence:** MEDIUM

## Feature Landscape

### Table Stakes (用户期望的基础功能)

这些是用户认为理所当然的功能。缺失会觉得产品不完整。

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| K8s Service 详情页 | 已有 Deployment/Pod/HPA 详情页，Service 详情页缺失导致功能不完整 | LOW | API `GetService` 后端已存在，只需前端页面 + 关联 Pod 展示 |
| K8s 资源操作（重启/扩缩容/删除） | 阿里云/腾讯云控制台标配，查看详情后必须能操作 | MEDIUM | Deployment 扩缩容、Pod 重启、Service/Deployment 删除 |
| Prometheus 告警规则 CRUD | 监控核心功能，用户需要自定义告警规则 | MEDIUM | PrometheusRule CRD，需要 list/get/create/update/delete |
| 执行历史过滤与搜索 | 执行记录多了以后无法定位问题 | LOW | 按时间范围、状态、脚本名、主机的过滤 |
| 仪表盘真实统计数据 | 当前 Dashboard 所有值都是 0 占位 | LOW | 在线用户数、活跃角色数、监控节点数从后端获取 |

### Differentiators (竞争优势功能)

非必需但有价值的功能，能体现产品特色。

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| K8s 详情页关联跳转 | 从 Deployment 详情直接跳转到其 Pod 列表、关联 Service、HPA | LOW | 提升导航效率 |
| 执行历史重试 | 执行失败后快速重试，无需重新选择主机和脚本 | MEDIUM | 复用之前的执行参数创建新执行 |
| 执行历史统计摘要 | 一眼看到今日/本周执行成功率、平均耗时 | MEDIUM | 需要后端聚合查询 |
| 告警规则预览/测试 | 创建告警规则前预览表达式是否正确 | HIGH | 需要对接 Prometheus query API |
| 仪表盘实时在线人数 | 直观了解平台活跃度 | LOW | WebSocket 或 SSE 推送更优，轮询可接受 |

### Anti-Features (常见但有问题的功能)

看起来好但实际会带来问题。

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| K8s 资源 YAML 在线编辑 | 想在页面上直接修改配置 | K8s 有完整的 kubectl apply 流程，在线编辑容易出错且无法做 diff | 仅提供 YAML 预览和复制，编辑用 kubectl |
| 执行历史实时流 | 希望看到执行过程中的实时输出 | 已有 ExecutionDetailPage 的 WebSocket 日志流，ExecutionsPage 是列表页不需要实时 | ExecutionsPage 可定期轮询状态，不加 WebSocket |
| 告警规则导入导出 | 想批量管理规则 | 格式兼容性、验证复杂性 | 提供规则模板功能代替 |
| Dashboard 全量实时刷新 | 希望所有数据实时更新 | 50-200 人场景下轮询压力可控，全量实时带来不必要复杂度 | 关键指标（在线人数）每分钟刷新，其他按需刷新 |

## Feature Dependencies

```
[K8s Service 详情页]
    └──requires──> [K8s API - GetService 详情]
                       └──requires──> [前端 ServiceDetailPage 组件]

[K8s 资源操作 - Deployment 扩缩容]
    └──requires──> [K8s API - Scale Deployment]

[K8s 资源操作 - Pod 重启]
    └──requires──> [K8s API - Delete Pod (重建)]

[Prometheus 告警规则 CRUD]
    └──requires──> [PrometheusRule CRD 支持]
                       └──requires──> [K8s API 或 Prometheus API]

[执行历史增强 - 过滤]
    └──requires──> [后端 execution 表查询优化]

[仪表盘增强 - 实时在线人数]
    └──requires──> [后端在线状态追踪机制]

[仪表盘增强 - 统计数据]
    └──requires──> [后端 aggregation 查询]
```

### Dependency Notes

- **K8s 资源操作需要先有详情页：** 操作入口在详情页，所以 Service 详情页和资源操作可以放在同一 phase
- **Prometheus 告警规则依赖 K8s API：** 使用 PrometheusRule CRD，需要集群内 Prometheus Operator 支持
- **仪表盘数据增强依赖后端统计能力：** 在线人数需要 session/heartbeat 机制，统计需要 SQL aggregation

## MVP Definition

### Launch With (v2.1)

最小可行功能集 — 验证核心价值。

- [ ] **K8s Service 详情页** — 补齐四件套（Deployment/Pod/HPA/Service），用户才不会觉得功能残缺
- [ ] **K8s Deployment 扩缩容操作** — 运维最常用的操作，从 HPA 详情页已有编辑模式可参考
- [ ] **Prometheus 告警规则列表页** — 先支持查看已有规则，满足"能看到"的需求
- [ ] **仪表盘在线用户数真实数据** — 从 0 变成真实数字，提升平台可信度

### Add After Validation (v2.x)

核心验证后逐步添加。

- [ ] **Prometheus 告警规则 Create/Edit/Delete** — 完整的 CRUD，触发条件是用户反馈"只能看不能改"
- [ ] **执行历史过滤与搜索** — 触发条件是执行记录超过 100 条难以查找
- [ ] **K8s 资源删除操作** — 带二次确认的删除能力
- [ ] **仪表盘活跃角色数/监控节点数** — 触发条件是用户要求更多统计

### Future Consideration (v3+)

等 PMF 确立后再考虑。

- [ ] **执行历史重试** — 需要较复杂的执行参数保存和回填
- [ ] **执行历史统计摘要** — 需要后端 aggregation 查询和存储
- [ ] **告警规则预览/测试** — 需要对接 Prometheus query API，复杂度高
- [ ] **K8s Pod 重启操作** — 删除并等待 Kubernetes 重建，动作较重

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| K8s Service 详情页 | HIGH | LOW | P1 |
| K8s Deployment 扩缩容 | HIGH | MEDIUM | P1 |
| 仪表盘在线用户数真实数据 | MEDIUM | LOW | P1 |
| Prometheus 告警规则查看 | HIGH | MEDIUM | P1 |
| Prometheus 告警规则 Create/Edit/Delete | HIGH | MEDIUM | P2 |
| 执行历史过滤与搜索 | MEDIUM | LOW | P2 |
| K8s 资源删除操作 | MEDIUM | MEDIUM | P2 |
| 仪表盘其他统计（角色数/节点数） | MEDIUM | LOW | P2 |
| 执行历史重试 | MEDIUM | HIGH | P3 |
| 告警规则预览/测试 | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for v2.1 launch
- P2: Should have, add when possible
- P3: Nice to have, future consideration

## Competitor Feature Analysis

| Feature | 阿里云 ACK 控制台 | 腾讯云 TKE 控制台 | Our Approach |
|---------|-------------------|------------------|--------------|
| K8s 资源详情页 | 完整详情 + 操作按钮 | 完整详情 + 操作按钮 | 先补齐详情页，操作能力按优先级添加 |
| 扩缩容操作 | 一键扩缩容滑块 | 一键扩缩容输入框 | 在 Deployment 详情页添加 InputNumber + 确认 |
| 告警规则管理 | 集成 Prometheus Rule | 集成 Prometheus Rule | 先列表 + 查看，再 CRUD |
| 执行历史 | 列表 + 详情 + 重试 | 列表 + 详情 | v2.1 先加过滤，v2.x 加重试 |
| 仪表盘 | 实时数据大屏 | 实时数据大屏 | 最低限度：每分钟刷新真实数据 |

## Sources

- 现有代码库分析：DeploymentDetailPage、PodDetailPage、HPADetailPage、ExecutionDetailPage、ExecutionsPage、DashboardPage
- 后端 API 分析：workload_controller.go、routes/workload_routes.go
- 前端 API 分析：kubernetes.ts、operations.ts
- PROJECT.md v2.1 milestone 定义

---

*Feature research for: 运维平台 v2.1 功能增强*
*Researched: 2026-05-09*
