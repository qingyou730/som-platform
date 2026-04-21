# Architecture Research: SOM-Platform

**Domain:** 公司级运维自动化统一入口平台
**Researched:** 2026-04-21
**Confidence:** MEDIUM

## Executive Summary

SOM-Platform is a **hub-and-spoke integration platform** — it sits between operators and their existing tools (Jenkins, Prometheus, Grafana, WeChat Work), providing a unified entry point. The architecture must handle three different integration patterns: (1) data polling/pulling from APIs, (2) webhook/event ingestion, and (3) iframe/link-out to existing UIs.

## Recommended Architecture: Layered Gateway Pattern

```
┌──────────────────────────────────────────────────────────┐
│                    React Frontend                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐│
│  │Dashboard │ │  CI/CD   │ │ Approval │ │ Asset Mgmt   ││
│  │  Module  │ │  Module  │ │  Module  │ │   Module     ││
│  └──────────┘ └──────────┘ └──────────┘ └──────────────┘│
│  ┌──────────┐ ┌──────────┐ ┌──────────────────────────┐  │
│  │ Alerting │ │  Auth    │ │     Layout/Router         │  │
│  │  Module  │ │  Module  │ │  (Console Shell)          │  │
│  └──────────┘ └──────────┘ └──────────────────────────┘  │
└──────────────────────┬───────────────────────────────────┘
                       │ REST API / WebSocket
┌──────────────────────┴───────────────────────────────────┐
│                   Go + Gin Backend                        │
│                                                           │
│  ┌─────────────────────────────────────────────────────┐ │
│  │              Gateway / Router Layer                  │ │
│  │  routes/ ├── auth.go  ├── dashboard.go  ├── cicd.go │ │
│  │          ├── alert.go ├── approval.go   ├── asset.go │ │
│  └──────────────────────┬──────────────────────────────┘ │
│                         │                                 │
│  ┌──────────────────────┴──────────────────────────────┐ │
│  │              Service Layer (Business Logic)          │ │
│  │                                                     │ │
│  │  ┌─────────────┐ ┌─────────────┐ ┌───────────────┐ │ │
│  │  │ MonitorSvc  │ │  CICDSvc    │ │ ApprovalSvc   │ │ │
│  │  │ (Prometheus  │ │  (Jenkins   │ │ (WeChat Work  │ │ │
│  │  │  adapter)   │ │  adapter)   │ │  adapter)     │ │ │
│  │  └──────┬──────┘ └──────┬──────┘ └───────┬───────┘ │ │
│  │         │               │                │          │ │
│  │  ┌──────┴──────┐ ┌──────┴──────┐ ┌───────┴───────┐ │ │
│  │  │ AlertSvc    │ │  AssetSvc   │ │  AuthSvc      │ │ │
│  │  │ (Webhook    │ │  (CMDB/     │ │  (Local+LDAP  │ │ │
│  │  │  ingester)  │ │  inventory) │ │  placeholder) │ │ │
│  │  └─────────────┘ └─────────────┘ └───────────────┘ │ │
│  └──────────────────────┬──────────────────────────────┘ │
│                         │                                 │
│  ┌──────────────────────┴──────────────────────────────┐ │
│  │              Model Layer (Data Access)               │ │
│  │  models/ ├── user.go ├── alert.go ├── task.go ...   │ │
│  │          ├── asset.go├── approval.go                │ │
│  └──────────────────────┬──────────────────────────────┘ │
│                         │                                 │
└─────────────────────────┼────────────────────────────────┘
                          │
              ┌───────────┴───────────┐
              │      MySQL 8.0        │
              └───────────────────────┘
```

## Component Boundaries

| Component | Responsibility | Interface |
|-----------|---------------|-----------|
| **Auth Module** | Login, session management, RBAC enforcement, LDAP placeholder | REST API |
| **Dashboard Module** | Aggregate monitoring data, render status overview | REST + WebSocket |
| **CI/CD Module** | Trigger builds, show build status/history, link to Jenkins UI | REST + WebSocket |
| **Approval Module** | Initiate approval flows, show status, receive webhook updates | REST + Webhook |
| **Alert Module** | Ingest alerts from Prometheus/Alertmanager, store, display | REST + Webhook |
| **Asset Module** | CRUD for servers/services, basic inventory | REST API |

## Data Flow Patterns

### Pattern 1: Monitoring Dashboard (Pull Model)
```
Frontend → GET /api/dashboard/metrics → MonitorSvc → Prometheus API → Transform → Return
```

### Pattern 2: CI/CD Build Trigger (Push + Poll)
```
Frontend → POST /api/cicd/trigger → CICDSvc → Jenkins API → Store build ID → Return
Frontend → GET /api/cicd/builds/{id} → CICDSvc → Jenkins API → Live status
```

### Pattern 3: Approval Workflow (Webhook Model)
```
User → POST /api/approval/create → ApprovalSvc → WeChat Work API → Store in MySQL
WeChat callback → POST /api/webhook/approval → Update status
```

### Pattern 4: Alert Ingestion (Event Model)
```
Alertmanager → POST /api/webhook/alert → AlertSvc → Store in MySQL → WebSocket broadcast
```

## Patterns to Follow

### Adapter Pattern for External Integrations
Each external tool is encapsulated behind a Go interface with a concrete adapter implementation.

### WebSocket for Live Updates
Build status, alert streams, dashboard refresh use WebSocket instead of polling.

### Unified API Response Envelope
All API responses use `{code, message, data}` format.

### Link-Out Strategy
For tools with existing UIs (Grafana, Jenkins), provide summary view and "Open in X" link.

## 架构适配性要求

> **核心要求:** 后端架构基于云原生平台支持的运维架构搭建，同时要适配不断迭代更多自动化流程触发和展示功能。

### 云原生架构适配要点

1. **微服务化设计:** 每个集成模块（监控、CI/CD、审批）独立为微服务，可独立部署和扩展
2. **K8s原生支持:** 支持Service Mesh、ConfigMap、Secret等K8s原生资源
3. **声明式配置:** 使用K8s CRD或Helm Chart管理运维流程定义
4. **事件驱动:** 基于K8s Event或消息队列实现事件驱动的自动化触发
5. **可观测性:** 平台自身需支持Prometheus指标暴露、Jaeger链路追踪

### 可迭代性设计要点

1. **插件化集成:** 外部系统适配器应支持热插拔，新集成无需修改核心代码
2. **流程编排引擎:** 设计可扩展的流程编排，支持添加新的自动化触发条件
3. **配置驱动:** 运维流程通过配置而非代码定义，新增流程无需重新编译
4. **版本化API:** API支持版本管理，新功能不影响已有集成

## Anti-Patterns to Avoid

1. **Direct SQL in Controllers** — All DB access through `models/` layer
2. **Tight Coupling to External API Formats** — Transform responses in Service Layer
3. **Storing External State as Source of Truth** — Query live data with short-lived caching
4. **Monolithic Handler Functions** — Thin handlers, heavy logic in Service Layer

## Suggested Build Order

```
Phase 1: Foundation
  ├── Project scaffolding (Go+Gin, React, MySQL schema)
  ├── Auth module (local login, JWT/session, RBAC skeleton)
  └── Unified API response pattern, middleware

Phase 2: First Integration (Monitoring)
  ├── MonitorSvc (Prometheus adapter)
  ├── Dashboard module
  ├── AlertSvc (Alertmanager webhook receiver)
  └── Alert module

Phase 3: CI/CD Integration
  ├── CICDSvc (Jenkins adapter)
  ├── CI/CD module
  └── WebSocket support

Phase 4: Workflow & Assets
  ├── ApprovalSvc (WeChat Work adapter)
  ├── AssetSvc (CRUD, basic inventory)
  └── Approval/Asset modules

Phase 5: Polish & Hardening
  ├── Link-out integrations
  ├── LDAP adapter placeholder
  ├── Error handling, logging
  └── K8s deployment manifests
```

---
*Generated: 2026-04-21*