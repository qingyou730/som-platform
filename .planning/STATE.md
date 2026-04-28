---
gsd_state_version: 1.0
milestone: v1.2
milestone_name: K8s 集群管理
status: completed
last_updated: "2026-04-28T03:58:00Z"
progress:
  total_phases: 4
  completed_phases: 4
  total_plans: 14
  completed_plans: 14
---

# Project State: SOM-Platform

## Project Reference

**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题
**Current Focus:** v1.2 post-UAT fixes — completed

## Current Position

**Milestone:** v1.2 K8s 集群管理 — COMPLETE
**Status:** All phases shipped (2026-04-28)

## v1.2 Post-UAT Fix (2026-04-28)

**Bug Fixed:**
- 404 console errors on K8s pages when no cluster configured
- JWT 401 on cluster management pages (userID vs userId casing)

**Files Changed:**
- `controllers/k8s_controller.go`: ctx.Get("userID") → ctx.Get("userId")
- `frontend/src/api/client.ts`: handle 404 in success interceptor with validateStatus:true

## Accumulated Context

### Decisions Made

| Decision | Rationale | Phase |
|----------|-----------|-------|
| Go+Gin后端 | 高性能、适合API开发 | Pre-project |
| React+TailwindCSS前端 | 组件化开发，阿里云风格 | Pre-project |
| MySQL 8.0存储 | 成熟稳定，适合结构化数据 | Pre-project |
| 本地认证优先 | 快速上线，预留LDAP接口 | Phase 1 |
| 监控优先集成 | 运维核心需求，验证集成模式 | Phase 2 |
| 有前端工具仅做跳转 | 避免重复实现已有优秀前端 | Phase 2 |
| gin-jwt + Casbin RBAC | Gin生态标准方案，LDAP扩展性好 | Phase 1 |
| AES-256-GCM加密 | SSH凭证加密存储 | v1.1 Phase 3 |
| SSH直接执行 | Agent模式v2考虑 | v1.1 Phase 4 |
| WebSocket实时日志 | coder/websocket方案 | v1.1 Phase 5 |
| Kubeconfig文件存储 | 多集群接入，Kubeconfig上传解析存储 | v1.2 Phase 7 |
| ClusterRegistry模式 | 多集群Clientset管理 | v1.2 Phase 7 |
| client-go Typed Client | 标准资源操作 | v1.2 Phase 8 |
| HPA autoscaling/v2 API | 标准扩缩容API | v1.2 Phase 9 |
| @xyflow/react deferred | 拓扑图v2考虑 | v1.2 Phase 10 |
| 统一 WorkloadService | 所有K8s资源在一个Service中 | v1.2 Phase 8 |
| Path参数API路由 | /clusters/:id/namespaces/:ns/pods | v1.2 Phase 8 |
| SSE日志流 | Server-Sent Events单向推送 | v1.2 Phase 8 |
| Cursor分页 | limit/continue token | v1.2 Phase 8 |
| Field+Label Selector | 同时支持两种过滤方式 | v1.2 Phase 8 |

- [Phase 07-data-models-kubeconfig-foundation]: TestKubeconfig endpoint does not require JWT auth (tests before cluster is saved)
- [Phase 08-workload-service-layer]: Context gathered — unified WorkloadService, SSE logs, cursor pagination
- [Phase 08]: Unified WorkloadService: All K8s resources in one service
- [Phase 08]: SSE log streaming via c.Stream() pattern
- [Phase 08]: Cursor pagination with continue token for ListPods
- [Phase 09]: HPA autoscaling/v2 API: client.AutoscalingV2().HorizontalPodAutoscalers() for standard K8s HPA operations
- [Phase 09]: StrategicMergePatchType: HPA partial updates for minReplicas/maxReplicas/metrics
- [Phase 09]: IClusterRegistry interface: HPAService now accepts interface instead of concrete *ClusterRegistry for testability
- [Phase 10]: K8s frontend infrastructure: kubernetesStore with lastNamespace, k8sApi with workload/HPA/SSE, K8sLayout with selectors, K8s routes registered
- [Phase 10-02]: Status badge colors per UI-SPEC: Running=green, Pending=gold, Failed=red, Succeeded=blue, Unknown=gray
- [Phase 10]: SSE EventSource with 3s reconnect timeout for log streaming resilience
- [Phase 10]: LogViewer Modal: 900px width, 70vh height, monospace pre-wrap, auto-scroll pause on scroll up
- [Phase 10]: DetailPage 3-tab layout (Overview/Events/YAML) per UI-SPEC D-05
- [Phase 10]: HPA edit form validates: minReplicas 1-100, maxReplicas 1-1000, metrics 0-100
- [Phase 10-04]: All 10 K8s routes wired to actual page components, closing the gap between frontend infrastructure and page implementations

### Previous Milestone Summary (v1.1)

| Phase | 功能 | 说明 |
|-------|------|------|
| 3 | Data Models & Encryption | SSH凭证/主机/脚本模型 + AES-256-GCM加密 |
| 4 | Service Layer & SSH Client | CRUD服务 + SSH连接测试 + 异步执行 |
| 5 | Execution Engine & WebSocket | 并行执行 + WebSocket实时日志 |
| 6 | Frontend & Integration | React页面 + WebSocket客户端 |

### v1.2 Phase Overview

| Phase | Goal | Requirements |
|-------|------|--------------|
| 7 | Data Models + Kubeconfig Foundation | CLUSTER-01~05, SEC-01~02 |
| 8 | Workload Service Layer | OVERVIEW-01~03, WORKLOAD-01~07, LOGS-01~03 |
| 9 | HPA Management | HPA-01~04 |
| 10 | Frontend Integration | K8s UI (UI hint) |

---

*Created: 2026-04-21*
*Updated: 2026-04-27 - Phase 8 context gathered, ready for planning*
