# Phase 27: K8s 详情页与操作 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-09
**Phase:** 27-K8s
**Areas discussed:** Service 详情页设计, Deployment 操作按钮布局, 删除确认交互, 409 Conflict 重试 UX, Pod/Service 操作

---

## Service 详情页设计

| Option | Description | Selected |
|--------|-------------|----------|
| 独立页面 | 新建 /kubernetes/services/:namespace/:name 路由，完整详情页，URL 可分享 | ✓ |
| 侧边抽屉 | 列表页右侧滑出抽屉，点击列表行展开，不换页但不方便分享和刷新 | |

**User's choice:** 独立页面
**Notes:** URL 可分享和刷新是关键考虑因素

---

## Service 详情页 - 关联 Pod 显示

| Option | Description | Selected |
|--------|-------------|----------|
| Pod 列表 Table | 在详情页内嵌 Table 显示匹配的 Pod，点击行跳转 Pod 详情，实时反映 selector | ✓ |
| 仅显示 Pod 名称列表 | 简单文本列表，不带分页，不跳转详情 | |
| 跳转 Pod 列表页 | 点击「查看 Pod」按钮，跳转到 Pod 列表页并自动带上 labelSelector 过滤 | |

**User's choice:** Pod 列表 Table

---

## Service 详情页 - 字段显示

| Option | Description | Selected |
|--------|-------------|----------|
| 全部显示 | 名称/命名空间/类型/ClusterIP/标签/选择器/端口映射/关联 Pod，全部展示 | ✓ |
| 基础 + 关联 Pod | 只显示核心字段 + 关联 Pod，省略部分次要信息 | |

**User's choice:** 全部显示

---

## Deployment 操作按钮布局

| Option | Description | Selected |
|--------|-------------|----------|
| 页面头部 | 详情页标题右侧，页面级别操作，与「返回」按钮同行，与 Tab 栏平行 | ✓ |
| 概览 Tab 内部 | 放在「副本数策略」卡片下方，操作区与数据贴近，但页面级操作通常在头部 | |
| 专属「操作」Tab | 新增第四个 Tab，只放操作相关按钮，其他 Tab 保持只读 | |

**User's choice:** 页面头部

---

## Deployment 扩缩容交互

| Option | Description | Selected |
|--------|-------------|----------|
| 数字输入框 + 按钮 | 页面头部显示当前副本数，旁边有 +/- 按钮或直接输入框，简洁直观 | ✓ |
| 弹窗编辑 | 点击「扩缩容」弹出 Modal，输入目标副本数，确认后执行 | |
| 输入框 + 确认按钮 | 头部显示输入框，输入后点确认，类似表单提交 | |

**User's choice:** 数字输入框 + 按钮

---

## Deployment 重启策略

| Option | Description | Selected |
|--------|-------------|----------|
| 删除全部 Pod | 直接删除 Deployment 下所有 Pod，K8s 自动用新副本重建，等效于重启，逻辑简单 | |
| RollingRestart | K8s 原生滚动式重启，先起新 Pod 再杀旧 Pod，更安全但实现更复杂 | |
| 两个都要有 | 同时提供快速重启和滚动重启两种方式 | ✓ |

**User's choice:** 两个行为都要有（快速重启 + 滚动重启）

---

## 删除确认交互

| Option | Description | Selected |
|--------|-------------|----------|
| 输入名称 + 影响范围 | 弹窗顶部显示影响范围（如「将删除 3 个 Pod」），中间输入框要求输入资源名称，匹配后才解锁删除按钮 | ✓ |
| 纯确认按钮 | 显示影响范围 + 确认按钮，无需输入名称，更快但安全性稍低 | |
| 下拉选择确认 | 下拉框选择资源名称作为二次确认，比输入更快捷 | |

**User's choice:** 输入名称 + 影响范围

---

## Pod 详情页操作

| Option | Description | Selected |
|--------|-------------|----------|
| 只需要删除按钮 | Pod 详情页只需「删除 Pod」按钮，Pod 不需要扩缩容/重启 | |
| 需要删除按钮并且要有日志查看按钮(扩展需求)要有日志实时刷新的按钮 | 需要删除按钮 + 日志查看按钮，日志实时刷新为扩展需求 | ✓ |

**User's choice:** 需要删除按钮并且要有日志查看按钮，日志实时刷新为扩展需求

---

## 409 Conflict 重试策略

| Option | Description | Selected |
|--------|-------------|----------|
| 静默重试 + 失败提示 | 自动重试 1-2 次（对用户透明），重试全部失败后才显示错误提示 | |
| 显示重试进度 | 按钮 loading 状态 + 文字「正在重试...」，告知用户正在处理 Conflict | |
| 手动重试按钮 | 遇到 409 直接提示用户，由用户决定是否重试，更可控但增加操作步骤 | ✓ |

**User's choice:** 手动重试按钮

---

## 409 重试 - 重新获取方式

| Option | Description | Selected |
|--------|-------------|----------|
| 自动重新获取 | 点击重试时，前端自动重新从 K8s API 获取最新 resourceVersion，再提交更新，对用户透明 | ✓ |
| 刷新后手动提交 | 提示用户「数据已过期，请刷新页面后重试」，用户主动刷新再操作 | |

**User's choice:** 自动重新获取

---

## Service 详情页操作

| Option | Description | Selected |
|--------|-------------|----------|
| 只需要删除按钮 | Service 详情页只需「删除 Service」按钮，不需要扩缩容/重启 | |
| 删除和编辑修改yaml都要有,如果其他地方有可以只有删除 | Service 详情页需要删除和编辑 YAML 两种操作 | ✓ |

**User's choice:** 删除和编辑修改 YAML 都要有（如果其他地方有可以只有删除）

---

## Deferred Ideas

- **Service YAML 编辑/修改**: 不在 Phase 27 scope 内（ROADMAP 只有 K8S-08 删除 Service）
- **Pod 日志实时刷新按钮**: 当前 LogViewer 已支持查看日志，实时刷新为功能增强，建议后续 phase
- **Pod 详情页增加日志实时刷新**: 用户提及的扩展需求

---

## Claude's Discretion

以下细节由 Claude 灵活处理，未在讨论中明确指定：
- Service 详情页 Table 中 Pod 列表的分页策略（使用现有 useK8sPaginatedList）
- 操作按钮的样式（参考现有 Ant Design Button 样式）
- 删除弹窗的文案细节（可参考阿里云控制台风格）
