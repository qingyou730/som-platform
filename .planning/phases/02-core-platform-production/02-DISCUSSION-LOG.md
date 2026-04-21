# Phase 2: Core Platform & Production - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-21
**Phase:** 02-core-platform-production
**Areas discussed:** 监控集成策略, 实时推送方式, 告警状态管理, 资产数据模型, K8s部署方式

---

## 监控集成策略

| Option | Description | Selected |
|--------|-------------|----------|
| 前端直连Prometheus | 简单，CORS问题，暴露地址 | |
| 后端代理转发 | 统一鉴权，可缓存，复用熔断器 | ✓ |
| 独立采集服务 | 解耦，可预处理，架构复杂 | |

**User's choice:** 混合策略：前端配置多环境地址 + 后端代理 + Grafana跳转+内嵌并行
**Notes:** 用户明确表示前端可配置各个环境prometheus地址，有按钮跳转grafana界面，可内嵌grafana视图

---

## 实时推送方式

| Option | Description | Selected |
|--------|-------------|----------|
| SSE | 实现简单，HTTP兼容，单向推送 | ✓ |
| WebSocket | 双向，低延迟，实现复杂 | |
| 前端轮询 | 简单，浪费资源，延迟高 | |

**User's choice:** A (SSE)
**Notes:** 用户询问SSE告警状态更新是否属于实时，经解释后确认SSE适合单向推送场景

---

## 告警状态管理

| Option | Description | Selected |
|--------|-------------|----------|
| 后端持久化 | 多用户共享，刷新不丢失 | ✓ |
| 前端内存 | 简单，刷新丢失，不共享 | |

**User's choice:** A (后端持久化)
**Notes:** 用户未明确，经追问后选择后端持久化

---

## 资产数据模型

| Option | Description | Selected |
|--------|-------------|----------|
| 统一模型 | 资产表+type字段区分 | |
| 分离模型 | servers表+services表独立 | ✓ |

**User's choice:** B (分离模型)
**Notes:** 服务器和服务概念分离更清晰

---

## K8s 部署方式

| Option | Description | Selected |
|--------|-------------|----------|
| Helm Chart | 包管理，模板化，版本管理 | ✓ |
| Kustomize | 原生K8s，声明式 | |
| 纯YAML | 简单直接，难以维护 | |

**User's choice:** A (Helm Chart)
**Notes:** 用户未提供具体理由

---

## Claude's Discretion

以下领域由Claude自主决定，未进行深度讨论：
- Prometheus具体指标查询语法
- SSE连接管理和重连策略
- Helm Chart values.yaml具体结构

## Deferred Ideas

- CI/CD集成（Jenkins） → v2范围
- 审批工作流（企微） → v2范围
