# Phase 8: Workload Service Layer - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-27
**Phase:** 08-workload-service-layer
**Areas discussed:** 服务结构设计, API 路由设计, 日志获取方式, 分页策略, 资源过滤方式

---

## 服务结构设计

| Option | Description | Selected |
|--------|-------------|----------|
| A: 统一 WorkloadService | 所有 K8s 资源在一个 Service 中 | ✓ |
| B: 资源类型独立服务 | PodService、DeploymentService 分开 | |
| C: 按功能分组 | WorkloadService + LogService | |

**User's choice:** A: 统一 WorkloadService
**Notes:** 类似 ClusterService 模式，与代码库风格一致

---

## API 路由设计

| Option | Description | Selected |
|--------|-------------|----------|
| A: Query 参数 | GET /api/v1/k8s/pods?cluster_id=1&namespace=default | |
| B: Path 参数 | GET /api/v1/k8s/clusters/:cluster_id/namespaces/:namespace/pods | ✓ |
| C: 混合风格 | GET /api/v1/k8s/namespaces/:namespace/pods?cluster_id=1 | |

**User's choice:** B: Path 参数
**Notes:** RESTful 风格，语义清晰

---

## 日志获取方式

| Option | Description | Selected |
|--------|-------------|----------|
| A: SSE | 单向推送，简单，HTTP 兼容性好 | ✓ |
| B: WebSocket | 复用 Phase 5 技术栈 | |
| C: 轮询 | 最简单但实时性差 | |

**User's choice:** A: SSE
**Notes:** Phase 5 WebSocket 用于双向执行日志，Phase 8 容器日志只需单向推送

---

## 分页策略

| Option | Description | Selected |
|--------|-------------|----------|
| A: Cursor 分页 | K8s API 原生方式，大数据量性能好 | ✓ |
| B: Offset 分页 | 简单，TanStack Query 原生支持 | |
| C: 支持两种 | 灵活但增加复杂度 | |

**User's choice:** A: Cursor 分页
**Notes:** K8s API 原生使用 continue token

---

## 资源过滤方式

| Option | Description | Selected |
|--------|-------------|----------|
| A: 支持两者 | Field Selector + Label Selector | ✓ |
| B: 仅 Label Selector | 名称不是 label，用户应该用 Namespace 过滤 | |
| C: 你来决定 | | |

**User's choice:** A: 支持两者
**Notes:** WORKLOAD-07 需要按名称、标签筛选

---

## Claude's Discretion

用户选择了让 Claude 决定的选项：
- 无（所有选项都由用户明确选择）

## Deferred Ideas

无 - 讨论保持在阶段范围内

