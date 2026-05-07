# Phase 21: Frontend Pagination Hooks + PodListPage - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-07
**Phase:** 21-frontend-pagination-hooks-podlistpage
**Areas discussed:** Hook 设计, 累计状态管理, Table 分页控件, UX 文本

---

## Hook 设计

| Option | Description | Selected |
|--------|-------------|----------|
| useK8sPaginatedList 泛型 hook（推荐） | 一个通用 hook 支持所有 K8s 资源类型。Phase 19 计划中提到的就是这个方向。 | ✓ |
| 资源专用 hooks（usePods, useDeployments 等） | 每个资源类型独立 hook，类型安全但需要写多个 | |
| PodListPage 直接改造，不抽 hook | 先只改 PodListPage，等 Phase 22 再考虑复用 | |

**User's choice:** useK8sPaginatedList 泛型 hook（推荐）

---

## 累计 Items 状态管理

| Option | Description | Selected |
|--------|-------------|----------|
| Hook 内部维护（推荐） | useK8sPaginatedList 内部维护 items[] 数组，loadMore 累加，外部只读。调用方简单。 | ✓ |
| Hook 返回 raw data，外部管理累加 | Hook 只返回当次请求结果，外部 caller 自己拼接累计数组。灵活性更高但调用方复杂。 | |

**User's choice:** Hook 内部维护（推荐）

---

## PodListPage 分页控件

| Option | Description | Selected |
|--------|-------------|----------|
| Table pagination + 内部累计状态（推荐） | Table 的 pagination prop 使用 { total, pageSize, current }，但实际翻页时只是加载更多（不跳页）。K8s cursor 分页不支持真正跳页。 | ✓ |
| pagination={false} + 自定义分页栏 | 保持 Table pagination=false，底部放自定义的分页信息显示 | |

**User's choice:** Table pagination + 内部累计状态（推荐）

---

## UX 文本显示

| Option | Description | Selected |
|--------|-------------|----------|
| Table footer 右侧（推荐） | Ant Design Table pagination prop 内置的 showTotal 插槽，简洁自然 | ✓ |
| Table 上方独立一行 | 表格上方单独一行文字提示 | |

**User's choice:** Table footer 右侧（推荐）

---

## Claude's Discretion

无 — 用户对所有灰色地带都做出了明确选择。

## Deferred Ideas

无 — 讨论保持在 phase scope 范围内。
