# Phase 10: Frontend Integration - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-27
**Phase:** 10-frontend-integration
**Areas discussed:** 导航结构, 持久化, 错误处理, 加载状态, Tab结构

---

## 导航结构

| Option | Description | Selected |
|--------|-------------|----------|
| 侧边栏嵌套菜单 (推荐) | K8s 菜单组在主 Layout 侧边栏，支持展开子菜单（集群总览、Workloads、HPA等） | ✓ |
| 内嵌子路由 | KubernetesPage 作为布局容器，内部用子路由展示不同页面 | |
| 顶部 Tab 切换 | 在 KubernetesPage 顶部用 Tab 切换不同模块 | |

**User's choice:** 侧边栏嵌套菜单
**Notes:** K8s 菜单组在主 Layout 侧边栏，支持展开子菜单。Phase 7 的 ClusterListPage 改造为子页面，入口改为侧边栏菜单。

---

## 持久化

| Option | Description | Selected |
|--------|-------------|----------|
| 是的，缓存 Namespace | kubernetesStore 同时缓存 lastNamespace，切换集群时自动选中上次的 Namespace | ✓ |
| 不需要，只存 clusterId | 保持简单，切换集群后 Namespace 重置为「全部命名空间」 | |
| 缓存所有筛选条件 | 缓存 namespace + labelSelector，切换页面后能恢复之前的筛选状态 | |

**User's choice:** 是的，缓存 Namespace
**Notes:** kubernetesStore 增加 `lastNamespace: string | null` 字段。

---

## 错误处理

| Option | Description | Selected |
|--------|-------------|----------|
| 全局错误提示 + 局部降级 (推荐) | 网络/500错误显示全局 message.error；404显示空状态；集群离线显示特殊离线状态 | ✓ |
| 统一 Error Boundary | K8s 页面用 Error Boundary 捕获所有错误，显示统一的错误重试页 | |
| Inline 错误状态 | 每个卡片/表格内部处理错误，显示内联错误消息和重试按钮 | |

**User's choice:** 全局错误提示 + 局部降级
**Notes:** 集群离线显示特殊离线状态（Tag + 提示）。

---

## 加载状态

| Option | Description | Selected |
|--------|-------------|----------|
| Skeleton 骨架屏 | Ant Design Skeleton 组件，表格内容区域显示骨架屏，内容加载完成后渐隐 | ✓ |
| Spinner + 内容 | Ant Design Spin 组件，中央显示 loading spinner | |
| 分步加载 | 先显示页面结构（表头、空 Namespace 选择），数据加载后填充 | |

**User's choice:** Skeleton 骨架屏
**Notes:** 使用 Ant Design Skeleton 组件。

---

## Tab结构

| Option | Description | Selected |
|--------|-------------|----------|
| Overview / Events / YAML (推荐) | 三个 Tab：Overview（主要信息）、Events（事件列表）、YAML（原始 YAML） | ✓ |
| Overview / YAML | 两个 Tab：Overview（含 Events）、YAML | |
| 不需要 Tab，单页滚动 | 详情页按顺序展示所有信息，不需要 Tab 切换 | |

**User's choice:** Overview / Events / YAML
**Notes:** Pod/Deployment/HPA 详情页使用三个 Tab。

---

## Claude's Discretion

以下区域用户未做具体决策，留给 Claude 决定：
- LogViewer Modal 的具体实现细节（流式日志刷新频率、滚动行为）
- HPA 编辑表单的 validation 规则（除 UI-SPEC 已定义的外）
- Namespace 列表为空时的处理
- 分页器的 UI 细节（是否显示总页数）

## Deferred Ideas

无 — 讨论保持在 phase 范围内。
