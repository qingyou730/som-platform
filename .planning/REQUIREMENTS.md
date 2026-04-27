# Requirements: v1.2 K8s 集群管理

**Milestone:** v1.2 K8s 集群管理
**Version:** 1.2
**Status:** Defined
**Created:** 2026-04-27

---

## CLUSTER — 集群接入管理

- [x] **CLUSTER-01**: 用户可以上传 kubeconfig 文件添加 K8s 集群
- [x] **CLUSTER-02**: 用户可以为集群设置名称和标签，方便识别
- [x] **CLUSTER-03**: 用户可以测试集群连通性（验证 API Server 可访问）
- [x] **CLUSTER-04**: 用户可以查看已添加的集群列表，支持切换当前操作的集群
- [x] **CLUSTER-05**: 用户可以删除已添加的集群

## OVERVIEW — 集群总览

- [x] **OVERVIEW-01**: 用户可以查看集群基本信息（API Server 版本、节点数、Namespace 数）
- [x] **OVERVIEW-02**: 用户可以查看集群节点概览（节点名称、状态、角色、CPU/内存）
- [x] **OVERVIEW-03**: 用户可以查看集群级资源统计（Total Pods、Running/Failed/Pending）

## WORKLOAD — Workload 管理

- [x] **WORKLOAD-01**: 用户可以按 Namespace 筛选查看 Pod 列表（名称、状态、重启次数、年龄）
- [x] **WORKLOAD-02**: 用户可以查看 Pod 详情（容器列表、资源使用、事件、标签注解）
- [x] **WORKLOAD-03**: 用户可以查看 Deployment 列表（名称、命名空间、副本数、可用副本数、状态）
- [x] **WORKLOAD-04**: 用户可以查看 Deployment 详情（Pod 模板、副本数策略、更新策略）
- [x] **WORKLOAD-05**: 用户可以查看 Service 列表（名称、类型、ClusterIP、端口、关联 Pod）
- [x] **WORKLOAD-06**: 用户可以查看 ConfigMap/Secret 列表（名称、命名空间、类型、Keys 数量）
- [x] **WORKLOAD-07**: 用户可以筛选/搜索 Workload 资源（按名称、标签、Namespace）

## LOGS — 容器日志

- [x] **LOGS-01**: 用户可以查看指定 Pod 的容器日志（支持多容器选择）
- [x] **LOGS-02**: 用户可以指定时间范围查看历史日志（since seconds 或 since time）
- [x] **LOGS-03**: 用户可以实时刷新容器日志（持续 Streaming 或手动刷新）

## HPA — HPA 管理

- [x] **HPA-01**: 用户可以查看集群中所有 HPA 资源列表（名称、命名空间、最小/最大副本数、当前副本数、目标 CPU/内存）
- [x] **HPA-02**: 用户可以查看单个 HPA 的详细信息（关联的 Deployment、扩缩容条件、历史事件）
- [x] **HPA-03**: 用户可以调整 HPA 的最小/最大副本数
- [x] **HPA-04**: 用户可以调整 HPA 的目标 CPU/内存阈值

## SEC — 安全

- [x] **SEC-01**: Kubeconfig 内容在数据库中加密存储（AES-256-GCM）
- [x] **SEC-02**: 用户只能看到自己有权限查看的集群资源（基于 Casbin RBAC）

---

## Future Requirements (Deferred to v1.3)

| Requirement | Description |
|-------------|-------------|
| TOPO-01 | 用户可以查看 Workload 拓扑图（Deployment → ReplicaSet → Pod → Service/ConfigMap 关系）|
| HELM-01 | 用户可以查看 Helm Release 列表（名称、命名空间、版本、状态）|
| HELM-02 | 用户可以部署/升级/回滚 Helm Release |
| YAML-01 | 用户可以编辑 YAML 并在集群中应用（含 dry-run 验证）|
| YAML-02 | 用户可以在应用前预览 YAML 变更差异（diff）|

---

## Out of Scope

| 特性 | 原因 |
|------|------|
| 集群创建/销毁 | 属于 IaC 范畴，应使用 Terraform/Ansible |
| Node/PV 深度管理 | 过于底层，非统一运维入口定位 |
| Pod Exec/Terminal | WebSocket 复杂度高，可通过 kubectl 直连 |
| Multi-tenant RBAC | 多租户支持在 v2 中考虑 |
| CRD 管理 | 复杂度高，先支持标准资源 |

---

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CLUSTER-01 ~ CLUSTER-05 | Phase 7 | Complete |
| SEC-01 ~ SEC-02 | Phase 7 | Complete |
| OVERVIEW-01 ~ OVERVIEW-03 | Phase 8 | Pending |
| WORKLOAD-01 ~ WORKLOAD-07 | Phase 8 | Pending |
| LOGS-01 ~ LOGS-03 | Phase 8 | Pending |
| HPA-01 ~ HPA-04 | Phase 9 | Pending |

---

*Generated: 2026-04-27*
*v1.2 K8s 集群管理 milestone*
