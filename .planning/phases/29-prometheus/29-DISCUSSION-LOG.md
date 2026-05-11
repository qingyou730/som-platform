# Phase 29: Prometheus 告警规则 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-11
**Phase:** 29-Prometheus
**Areas discussed:** 告警规则数据模型, PromQL 验证实现, Prometheus 同步策略, UI 列表布局

---

## 告警规则数据模型

| Option | Description | Selected |
|--------|-------------|----------|
| 名称 + PromQL + for + severity + labels | 最小字段集，最少字段优先，扩展性强 | |
| 添加描述 + annotations + 审批流程 | 完整字段集，适合生产环境 | ✓ |
| 完整 Prometheus rule_groups 格式 | 与 Prometheus /rules API 返回结构完全对齐 | |

**User's choice:** 添加描述 + annotations + 审批流程
**Notes:** 后续确认：审批流程 defer，只实现 enabled 开关（方案 A）

---

| Option | Description | Selected |
|--------|-------------|----------|
| JSON 列存储 (TEXT/JSON) | 直接存 JSON 字符串，GORM Scan/Value 自动序列化，参考 models/alert.go | ✓ |
| 独立关联表 (labels 表) | AlertRuleLabel 关联表，适合标签数量固定且需索引的场景 | |
| PostgreSQL hstore / JSONB | MySQL 不适用 | |

**User's choice:** JSON 列存储 (TEXT/JSON)

---

| Option | Description | Selected |
|--------|-------------|----------|
| 仅启用开关 (enabled flag) | enabled boolean 字段，创建后默认禁用，人工开启，简单直接 | ✓ |
| 启用 + 审批状态双字段 | enabled + approval_status，创建后需审批才能启用，流程严谨但复杂 | |
| 审批流程不在本 phase | 审批流程属于工作流扩展，Phase 29 只实现 enabled 开关 | |

**User's choice:** 仅启用开关 (enabled flag)

---

| Option | Description | Selected |
|--------|-------------|----------|
| 必填，默认 0 (立即触发) | for 字段 NOT NULL，用户必须填写一个值 | |
| 可选，允许多种格式 | for 字段允许 NULL，前端支持 1m/5m/10m/30m/1h 等预设 | ✓ |
| 后端统一按秒存储，前端格式化显示 | 存储秒数整数，前端显示「X分钟」格式 | |

**User's choice:** 可选，允许多种格式

---

## PromQL 验证实现

| Option | Description | Selected |
|--------|-------------|----------|
| 前端即时验证（输入时） | 用户输入时实时调后端 API 验证，需防抖 | |
| 后端保存时验证 | 点击保存时才调后端验证，实现简单 | |
| 前端即时 + 后端保存双验证 | 输入时前端验证（防抖），保存时后端再次验证，最安全 | ✓ |

**User's choice:** 前端即时 + 后端保存双验证

---

| Option | Description | Selected |
|--------|-------------|----------|
| Prometheus /api/v1/query API | 调 Prometheus 的 query API，limit=0 仅验证表达式可解析，最准确 | ✓ |
| 前端正则 + 后端 PromQL parser | 前端简单正则初步检查，后端用 promql parser 库，不依赖外部 Prometheus | |
| 仅后端 Prometheus API 验证 | 只依赖 Prometheus /api/v1/query，简单直接 | |

**User's choice:** Prometheus /api/v1/query API

---

| Option | Description | Selected |
|--------|-------------|----------|
| Prometheus 不可达时阻止保存 | 返回错误，阻止用户保存规则，安全优先 | |
| Prometheus 不可达时允许保存（带警告） | 前端显示警告，但仍允许保存，可用性优先 | |
| Prometheus 不可达时提示但可选保存 | 前端显示警告，用户可选择「仍要保存」或「取消」，用户自主决定 | ✓ |

**User's choice:** Prometheus 不可达时提示但可选保存

---

## Prometheus 同步策略

| Option | Description | Selected |
|--------|-------------|----------|
| Alertmanager API (/api/v2/alerts) | 调 Alertmanager 的 /api/v2/alerts 接口发送已触发告警 | |
| Prometheus rule files + SIGHUP | 将规则写入 Prometheus rule files，然后发送 SIGHUP 重新加载，原生方式 | ✓ |
| 暂不实现同步 (MVP) | 仅实现 CRUD 存储，同步逻辑后续 phase 再加 | |

**User's choice:** Prometheus rule files + SIGHUP

---

| Option | Description | Selected |
|--------|-------------|----------|
| 本地文件系统 (/data/prometheus/rules/) | 规则文件存本地磁盘，Kubernetes 环境需挂载 PVC | |
| ConfigMap 挂载 | 规则写入 K8s ConfigMap，通过 volume mount 挂载到 Prometheus pod，K8s 原生 | ✓ |
| 远程对象存储 (S3/MinIO) | 适合多集群场景，配置复杂 | |

**User's choice:** ConfigMap 挂载

---

## UI 列表布局

| Option | Description | Selected |
|--------|-------------|----------|
| Ant Design Table (分页) | Table 组件，支持排序、分页、筛选，适合规则数量多的场景 | |
| 卡片网格布局 | Card 组件网格展示，直观，适合规则数量少（<50条） | |
| Table + 详情抽屉 | Table 列表 + 右侧 Drawer 展示详情和编辑，保持页面上下文 | ✓ |

**User's choice:** Table + 详情抽屉

---

| Option | Description | Selected |
|--------|-------------|----------|
| Modal 弹窗表单 | 点击新建/编辑时弹出 Modal，不离开当前页面 | |
| 新页面路由 (/alerts/new) | 新建跳转独立页面，编辑在详情抽屉中继续，适合复杂表单 | ✓ |
| 详情抽屉内编辑 | 点击编辑时抽屉内切换为编辑模式，最紧凑 | |

**User's choice:** 新页面路由 (/alerts/new)

---

| Option | Description | Selected |
|--------|-------------|----------|
| Tag 标签展示 | Ant Design Tag 展示 severity 和 enabled 状态，直观，与现有风格一致 | ✓ |
| 图标 + 文字 | 用图标配合文字标签，醒目但占用空间大 | |
| 颜色 + 徽章 (Badge) | Badge 徽章展示状态，紧凑但不够明显 | |

**User's choice:** Tag 标签展示

---

## Deferred Ideas

- **告警规则审批流程**：完整 approval_status + approved_by 字段 defer 到后续 phase
- **告警规则预览/测试**：ROADMAP.md 标注为 out of scope，后续 phase 再考虑
- **Prometheus reload 触发机制**：SIGHUP vs kubectl rollout restart vs Prometheus API reload，具体方案待 planner 调研

---

*Phase: 29-Prometheus*
*Discussion completed: 2026-05-11*
