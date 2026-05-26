# SOM-Platform (Smart Operations Management Platform)

> 公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。

---

## 项目概述

- **定位**: 面向中型公司(50-200人)的开发和运维团队
- **部署环境**: Kubernetes
- **技术栈**:
  - 后端: Go 1.24+ / Gin 框架
  - 前端: React 19 / TypeScript / TailwindCSS / Ant Design
  - 数据库: MySQL 8.0
  - 缓存: Redis (按需)
- **架构**: MVC 模式

---

## 前端功能模块

### 页面路由结构

| 路由路径 | 页面组件 | 功能说明 |
|---------|---------|---------|
| `/` | DashboardPage | 仪表盘首页，展示统计概览 |
| `/monitoring` | MonitoringDashboard | 监控概览页面 |
| `/monitoring/alerts` | AlertListPage | 告警列表 |
| `/monitoring/alert-rules` | AlertRulesPage | 告警规则管理 |
| `/alerts/new` | AlertRuleCreatePage | 创建告警规则 |
| `/alerts/:id/edit` | AlertRuleEditPage | 编辑告警规则 |
| `/monitoring/configs` | PrometheusConfigPage | Prometheus 配置管理 |
| `/assets` | AssetOverview | 资产管理概览 |
| `/assets/servers` | AssetOverview | 服务器资产 |
| `/assets/services` | AssetOverview | 服务资产 |
| `/operations/credentials` | CredentialsPage | SSH 凭证管理 |
| `/operations/hosts` | HostsPage | 主机管理 |
| `/operations/scripts` | ScriptsPage | 脚本管理 |
| `/operations/executions` | ExecutionsPage | 脚本执行记录 |
| `/operations/executions/:executionId` | ExecutionDetailPage | 执行详情 |
| `/operations/pending-users` | PendingUsersPage | 待审批用户 |
| `/operations/users` | UsersPage | 用户管理 |
| `/announcements` | AnnouncementsPage | 公告管理 |
| `/workflows` | WorkflowListPage | 工作流列表 |
| `/workflows/:id` | WorkflowEditorPage | 工作流编辑器 |
| `/workflows/:id/executions/:executionId` | WorkflowExecutionStatusPage | 工作流执行状态 |
| `/kubernetes` | KubernetesPage | Kubernetes 集群列表 |
| `/kubernetes/overview` | ClusterOverviewPage | 集群概览 |
| `/kubernetes/workloads/namespaces/:namespace/pods` | PodListPage | Pod 列表 |
| `/kubernetes/workloads/namespaces/:namespace/pods/:pod` | PodDetailPage | Pod 详情 |
| `/kubernetes/workloads/namespaces/:namespace/deployments` | DeploymentListPage | Deployment 列表 |
| `/kubernetes/workloads/namespaces/:namespace/deployments/:deployment` | DeploymentDetailPage | Deployment 详情 |
| `/kubernetes/workloads/namespaces/:namespace/services` | ServiceListPage | Service 列表 |
| `/kubernetes/workloads/namespaces/:namespace/services/:service` | ServiceDetailPage | Service 详情 |
| `/kubernetes/workloads/namespaces/:namespace/configmaps` | ConfigMapListPage | ConfigMap 列表 |
| `/kubernetes/workloads/namespaces/:namespace/secrets` | SecretListPage | Secret 列表 |
| `/kubernetes/workloads/hpa` | HPAListPage | HPA 列表 |
| `/kubernetes/workloads/namespaces/:namespace/hpa/:name` | HPADetailPage | HPA 详情 |

### 前端 API 层 (src/api/)

#### 1. client.ts - Axios 客户端配置
- `baseURL`: `/api/v1`
- JWT Token 自动注入
- Token 刷新拦截器 (401 自动刷新)
- K8s API 特殊处理 (404 返回空数据)
- 错误消息 Toast 提示

#### 2. workflow.ts - 工作流 API

| 方法 | 路径 | 功能 |
|-----|------|------|
| `GET` | `/workflows` | 获取工作流列表 |
| `GET` | `/workflows/:id` | 获取工作流详情 |
| `POST` | `/workflows` | 创建工作流 |
| `PUT` | `/workflows/:id` | 更新工作流 |
| `DELETE` | `/workflows/:id` | 删除工作流 |
| `GET` | `/workflows/check-name/:name` | 检查名称可用性 |
| `GET` | `/workflows/:id/canvas` | 获取画布数据 |
| `PUT` | `/workflows/:id/canvas` | 保存画布数据 |
| `POST` | `/workflows/:id/execute` | 启动工作流执行 |
| `GET` | `/workflows/:id/executions` | 获取执行历史 |
| `GET` | `/workflows/nodes/:nodeId/historical-logs` | 获取节点历史日志 |
| `GET` | `/workflow-executions/:id` | 获取执行详情 |
| `GET` | `/workflow-executions/:id/nodes` | 获取节点执行列表 |
| `GET` | `/workflow-executions/:id/nodes/:nodeId/logs` | 获取节点执行日志 |
| `GET` | `/workflow-executions/:id/logs` | 流式获取执行日志 |
| `POST` | `/workflow-nodes/:nodeId/execute` | 执行单个节点 |

#### 3. kubernetes.ts - Kubernetes API

**Cluster API** (`/clusters`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/clusters` | 集群列表 | `page`, `pageSize` |
| `GET` | `/clusters/:id` | 获取集群详情 | - |
| `POST` | `/clusters` | 创建集群 | `{ name, labels?, kubeconfig }` |
| `PUT` | `/clusters/:id` | 更新集群 | `{ name?, labels? }` |
| `DELETE` | `/clusters/:id` | 删除集群 | - |
| `POST` | `/clusters/:id/test` | 测试连接 | - |
| `POST` | `/clusters/test-kubeconfig` | 测试 kubeconfig | `{ kubeconfig }` |

**Workload API** (`/k8s/clusters/:clusterId`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/k8s/clusters/:id/overview` | 集群概览 | - |
| `GET` | `/k8s/clusters/:id/nodes` | 节点列表 | - |
| `GET` | `/k8s/clusters/:id/namespaces` | 命名空间列表 | - |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/pods` | Pod 列表 | `limit`, `continue`, `fieldSelector`, `labelSelector` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/pods/:pod` | Pod 详情 | - |
| `DELETE` | `/k8s/clusters/:id/namespaces/:ns/pods/:pod` | 删除 Pod | - |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/pods/:pod/logs/stream` | Pod 日志流 | `container`, `tailLines`, `sinceSeconds` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/deployments` | Deployment 列表 | `limit`, `continue`, `fieldSelector`, `labelSelector` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/deployments/:name` | Deployment 详情 | - |
| `PATCH` | `/k8s/clusters/:id/namespaces/:ns/deployments/:name` | 更新 Deployment | `{ replicas?, mode?, resourceVersion? }` |
| `DELETE` | `/k8s/clusters/:id/namespaces/:ns/deployments/:name` | 删除 Deployment | - |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/services` | Service 列表 | `limit`, `continue` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/services/:name` | Service 详情 | - |
| `DELETE` | `/k8s/clusters/:id/namespaces/:ns/services/:name` | 删除 Service | - |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/configmaps` | ConfigMap 列表 | `limit`, `continue` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/secrets` | Secret 列表 | `limit`, `continue` |
| `GET` | `/k8s/clusters/:id/hpas` | HPA 列表 | `limit`, `continue`, `namespace` |
| `GET` | `/k8s/clusters/:id/namespaces/:ns/hpas/:name` | HPA 详情 | - |
| `PATCH` | `/k8s/clusters/:id/namespaces/:ns/hpas/:name` | 更新 HPA | `{ minReplicas?, maxReplicas?, targetCPUPercent?, targetMemoryPercent? }` |

#### 4. operations.ts - 运维操作 API

**Credential API** (`/credentials`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/credentials` | 凭证列表 | `page`, `pageSize`, `name?` |
| `GET` | `/credentials/:id` | 获取凭证详情 | - |
| `POST` | `/credentials` | 创建凭证 | `{ name, type, username, password? \| privateKey? }` |
| `PUT` | `/credentials/:id` | 更新凭证 | Partial |
| `DELETE` | `/credentials/:id` | 删除凭证 | - |

**Host API** (`/hosts`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/hosts` | 主机列表 | `page`, `pageSize`, `tags?`, `name?` |
| `GET` | `/hosts/:id` | 获取主机详情 | - |
| `POST` | `/hosts` | 创建主机 | `{ name, hostname, port?, tags?, defaultCredId? }` |
| `PUT` | `/hosts/:id` | 更新主机 | Partial |
| `DELETE` | `/hosts/:id` | 删除主机 | - |
| `POST` | `/hosts/:id/test` | 测试连接 | - |
| `POST` | `/hosts/batch-test` | 批量测试 | `{ hostIds: number[] }` |

**Script API** (`/scripts`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/scripts` | 脚本列表 | `page`, `pageSize`, `interpreter?`, `name?` |
| `GET` | `/scripts/:id` | 获取脚本详情(含内容) | - |
| `POST` | `/scripts` | 创建脚本 | `{ name, description?, interpreter, content }` |
| `PUT` | `/scripts/:id` | 更新脚本 | Partial |
| `DELETE` | `/scripts/:id` | 删除脚本 | - |

**Execution API** (`/executions`)

| 方法 | 路径 | 功能 | 参数 |
|-----|------|------|------|
| `GET` | `/executions` | 执行记录列表 | `page`, `pageSize`, `rangeStart?`, `rangeEnd?`, `statuses?`, `scriptIds?`, `hostIds?` |
| `GET` | `/executions/:id` | 执行详情 | - |
| `POST` | `/executions` | 提交执行 | `{ scriptId, hostIds, mode: 'serial' \| 'parallel' }` |
| `DELETE` | `/executions/:id` | 取消执行 | - |

#### 5. dashboard.ts - 仪表盘 API

| 方法 | 路径 | 功能 | 返回类型 |
|-----|------|------|---------|
| `GET` | `/dashboard/online-users` | 在线用户数 | `number` |
| `GET` | `/dashboard/online-users-list` | 在线用户列表 | `OnlineUser[]` |
| `GET` | `/dashboard/active-roles` | 活跃角色数 | `number` |
| `GET` | `/dashboard/active-roles-list` | 活跃角色列表 | `ActiveRole[]` |
| `GET` | `/dashboard/monitoring-nodes` | 监控节点数 | `number` |
| `GET` | `/dashboard/execution-stats` | 执行统计 | `{ total, successRate }` |
| `GET` | `/dashboard/executions-list` | 最近执行列表 | `ExecutionRecord[]` |

#### 6. alertRuleApi.ts - 告警规则 API

| 方法 | 路径 | 功能 | 参数/Body |
|-----|------|------|----------|
| `GET` | `/alert-rules` | 告警规则列表 | `env` (query) |
| `GET` | `/alert-rules/:id` | 获取规则详情 | - |
| `POST` | `/alert-rules` | 创建规则 | `CreateAlertRuleRequest` |
| `PUT` | `/alert-rules/:id` | 更新规则 | `UpdateAlertRuleRequest` |
| `DELETE` | `/alert-rules/:id` | 删除规则 | - |
| `GET` | `/alert-rules/validate` | 验证 PromQL | `query`, `env` (query) |

#### 7. announcement.ts - 公告 API

| 方法 | 路径 | 功能 | 说明 |
|-----|------|------|------|
| `GET` | `/announcements/active` | 获取有效公告 | 当前用户可见的公告 |
| `POST` | `/announcements/:id/read` | 标记已读 | 幂等操作 |
| `GET` | `/announcements` | 公告列表(管理) | `page`, `pageSize` |
| `GET` | `/announcements/:id` | 公告详情 | - |
| `POST` | `/announcements` | 创建公告 | `{ title, content, priority, isPinned?, startTime?, expiredAt? }` |
| `PUT` | `/announcements/:id` | 更新公告 | Partial |
| `DELETE` | `/announcements/:id` | 删除公告 | 软删除 |

#### 8. prometheusConfig.ts - Prometheus 配置 API

| 方法 | 路径 | 功能 |
|-----|------|------|
| `GET` | `/monitoring/configs` | 配置列表 |
| `GET` | `/monitoring/configs/:id` | 配置详情 |
| `POST` | `/monitoring/configs` | 创建配置 |
| `PUT` | `/monitoring/configs/:id` | 更新配置 |
| `DELETE` | `/monitoring/configs/:id` | 删除配置 |

#### 9. 资产 API (`/assets`)

| 方法 | 路径 | 功能 |
|-----|------|------|
| `GET/POST` | `/assets/servers` | 服务器列表/创建 |
| `GET/PUT/DELETE` | `/assets/servers/:id` | 服务器 CRUD |
| `GET/POST` | `/assets/services` | 服务列表/创建 |
| `PUT/DELETE` | `/assets/services/:id` | 服务 CRUD |
| `GET/POST` | `/assets/tags` | 标签列表/创建 |
| `DELETE` | `/assets/tags/:id` | 删除标签 |

#### 10. 认证 API (`/auth`)

| 方法 | 路径 | 功能 |
|-----|------|------|
| `POST` | `/auth/register` | 用户注册 |
| `POST` | `/auth/login` | 用户登录 |
| `POST` | `/auth/refresh-token` | 刷新 Token |
| `POST` | `/auth/refresh` | 刷新 Access Token |
| `POST` | `/auth/logout` | 登出 |
| `POST` | `/auth/reset-password` | 重置密码 |
| `GET` | `/auth/me` | 获取当前用户 |

#### 11. 用户 API (`/users`)

| 方法 | 路径 | 功能 | 说明 |
|-----|------|------|------|
| `GET` | `/users` | 用户列表 | 支持 `status` 筛选 |
| `GET` | `/users/:id` | 用户详情 | - |
| `PUT` | `/users/:id` | 更新用户 | - |
| `DELETE` | `/users/:id` | 删除用户 | - |
| `POST` | `/users/assign-role` | 分配角色 | - |
| `GET` | `/users/roles` | 角色列表 | 支持 `isActive` 筛选 |
| `GET` | `/users/:id/approval-records` | 审批记录 | - |
| `GET` | `/pending-users` | 待审批用户 | Admin 专用 |
| `POST` | `/pending-users/:id/approve` | 审批通过 | Admin 专用 |
| `POST` | `/pending-users/:id/reject` | 审批拒绝 | Admin 专用 |

#### 12. 监控 API (`/monitoring`)

| 方法 | 路径 | 功能 |
|-----|------|------|
| `GET` | `/monitoring/metrics/summary` | 指标汇总 |
| `GET` | `/monitoring/query` | Prometheus 查询 |
| `GET` | `/monitoring/instances` | 监控实例列表 |

#### 13. 实时通信 API

| 类型 | 路径 | 功能 |
|-----|------|------|
| WebSocket | `/ws/execution/:executionId` | 执行日志实时流 |
| SSE | `/api/v1/sse/metrics` | 指标 SSE 推送 |

### 前端 Hooks (src/hooks/)

| Hook | 功能 |
|-----|------|
| `useWorkflows` | 工作流列表查询 |
| `useWorkflowExecution` | 工作流执行状态 |
| `useExecutions` | 脚本执行记录 |
| `useCredentials` | 凭证管理 |
| `useHosts` | 主机管理 |
| `useScripts` | 脚本管理 |
| `useAlertRules` | 告警规则 |
| `useAnnouncements` | 公告(用户视图) |
| `useAnnouncementsAdmin` | 公告(管理视图) |
| `useApprovalHistory` | 审批历史 |
| `useAssignRole` | 角色分配 |
| `usePendingUsers` | 待审批用户 |
| `usePrometheusConfig` | Prometheus 配置 |
| `useRoles` | 角色列表 |
| `useUsers` | 用户列表 |
| `useK8sPaginatedList` | K8s 分页列表 |
| `useLogStream` | 日志流订阅 |
| `useWebSocket` | WebSocket 连接 |
| `useSSE` | SSE 连接 |

---

## 后端模块详解

### 目录结构

```
som-platform/
├── main.go                 # 应用入口
├── config/                 # 配置管理
├── controllers/            # 控制器层 (22个)
├── models/                 # 数据模型层 (24个)
├── routes/                 # 路由定义 (22个)
├── services/               # 业务逻辑层 (35个)
├── middleware/             # 中间件
├── pkg/                    # 公共包
│   ├── errors/            # 错误处理
│   ├── response/          # 统一响应
│   └── logger/            # 日志
├── migrations/             # 数据库迁移
├── helm/                  # Helm 部署配置
└── config.yaml            # 配置文件
```

### 后端服务层 (services/)

| 服务文件 | 功能说明 |
|---------|---------|
| `workflow_service.go` | 工作流 CRUD、画布保存 |
| `workflow_execution_service.go` | 工作流执行引擎、节点调度 |
| `execution_service.go` | 脚本执行管理 |
| `execution_worker.go` | 执行 Worker (Redis Pub/Sub) |
| `credential_svc.go` | SSH 凭证加解密存储 |
| `host_svc.go` | 主机管理、连接测试 |
| `script_svc.go` | 脚本管理 |
| `ssh_executor.go` | SSH 执行器 |
| `cluster_service.go` | K8s 集群管理 |
| `cluster_registry.go` | 集群注册表(单例) |
| `workload_service.go` | K8s Workload 操作 |
| `hpa_service.go` | HPA 弹性伸缩管理 |
| `dashboard_svc.go` | 仪表盘数据聚合 |
| `alert_rule_service.go` | 告警规则管理 |
| `alert_service.go` | 告警处理 |
| `announcement_service.go` | 公告管理 |
| `asset_service.go` | 资产管理 |
| `auth_service.go` | 认证服务 |
| `casbin_service.go` | RBAC 权限引擎 |
| `user_service.go` | 用户管理 |
| `menu_service.go` | 菜单管理 |
| `prometheus_config_svc.go` | Prometheus 配置 |
| `refresh_token_svc.go` | Refresh Token 管理 |
| `pubsub_service.go` | Redis Pub/Sub |
| `websocket_handler.go` | WebSocket 处理器 |
| `sse_service.go` | SSE 服务 |

### 后端模型层 (models/)

| 模型文件 | 数据库表 | 功能 |
|---------|---------|------|
| `workflow.go` | workflows | 工作流 |
| `workflow_execution.go` | workflow_executions | 工作流执行记录 |
| `workflow_node_execution.go` | workflow_node_executions | 节点执行记录 |
| `execution.go` | executions | 脚本执行记录 |
| `credential.go` | credentials | SSH 凭证 |
| `host.go` | hosts | 主机 |
| `script.go` | scripts | 脚本 |
| `k8s_cluster.go` | k8s_clusters | K8s 集群配置 |
| `alert_rule.go` | alert_rules | 告警规则 |
| `alert.go` | alerts | 告警记录 |
| `announcement.go` | announcements | 公告 |
| `user_announcement_read.go` | 用户公告阅读记录 |
| `user.go` | users | 用户 |
| `user_approval.go` | 用户审批记录 |
| `password_reset.go` | 密码重置令牌 |
| `role.go` | roles | 角色 |
| `prometheus_config.go` | prometheus_configs | Prometheus 配置 |
| `service.go` | services | 服务资产 |
| `server.go` | servers | 服务器资产 |
| `asset_tag.go` | asset_tags | 资产标签 |
| `audit_log.go` | audit_logs | 审计日志 |
| `menu.go` | menus | 菜单 |
| `init.go` | 数据库初始化 |

### 数据库迁移 (migrations/)

支持 MySQL 8.0，包含完整的表结构迁移文件。

### API 路由汇总表

#### 认证相关 `/api/v1/auth`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `POST` | `/auth/register` | 注册 |
| `POST` | `/auth/login` | 登录 |
| `POST` | `/auth/refresh-token` | 刷新 Token |
| `POST` | `/auth/refresh` | 刷新 Access Token (需 JWT) |
| `POST` | `/auth/logout` | 登出 (需 JWT) |
| `POST` | `/auth/reset-password` | 重置密码 |
| `GET` | `/auth/me` | 当前用户 (需 JWT) |

#### 用户相关 `/api/v1/users`

| 方法 | 路径 | 说明 | 权限 |
|-----|------|------|------|
| `GET` | `/users` | 用户列表 | JWT |
| `GET` | `/users/:id` | 用户详情 | JWT |
| `PUT` | `/users/:id` | 更新用户 | JWT |
| `DELETE` | `/users/:id` | 删除用户 | JWT |
| `POST` | `/users/assign-role` | 分配角色 | JWT + Casbin |
| `GET` | `/users/roles` | 角色列表 | JWT |
| `GET` | `/users/:id/approval-records` | 审批记录 | JWT |
| `GET` | `/pending-users` | 待审批用户 | Admin |
| `POST` | `/pending-users/:id/approve` | 审批通过 | Admin |
| `POST` | `/pending-users/:id/reject` | 审批拒绝 | Admin |

#### K8s 集群 `/api/v1`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/clusters` | 集群列表 |
| `GET` | `/clusters/:id` | 集群详情 |
| `POST` | `/clusters` | 添加集群 |
| `PUT` | `/clusters/:id` | 更新集群 |
| `DELETE` | `/clusters/:id` | 删除集群 |
| `POST` | `/clusters/:id/test` | 测试连接 |
| `POST` | `/clusters/test-kubeconfig` | 测试 kubeconfig (无需认证) |

#### K8s Workload `/api/v1/k8s/clusters/:clusterId`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/overview` | 集群概览 |
| `GET` | `/nodes` | 节点列表 |
| `GET` | `/namespaces` | 命名空间列表 |
| `GET` | `/namespaces/:ns/pods` | Pod 列表 |
| `GET` | `/namespaces/:ns/pods/:pod` | Pod 详情 |
| `DELETE` | `/namespaces/:ns/pods/:pod` | 删除 Pod |
| `GET` | `/namespaces/:ns/pods/:pod/logs/stream` | Pod 日志流 (SSE) |
| `GET` | `/namespaces/:ns/deployments` | Deployment 列表 |
| `GET` | `/namespaces/:ns/deployments/:name` | Deployment 详情 |
| `PATCH` | `/namespaces/:ns/deployments/:name` | 更新 Deployment |
| `DELETE` | `/namespaces/:ns/deployments/:name` | 删除 Deployment |
| `GET` | `/namespaces/:ns/services` | Service 列表 |
| `GET` | `/namespaces/:ns/services/:name` | Service 详情 |
| `DELETE` | `/namespaces/:ns/services/:name` | 删除 Service |
| `GET` | `/namespaces/:ns/configmaps` | ConfigMap 列表 |
| `GET` | `/namespaces/:ns/secrets` | Secret 列表 |
| `GET` | `/hpas` | HPA 列表 |
| `GET` | `/namespaces/:ns/hpas/:name` | HPA 详情 |
| `PATCH` | `/namespaces/:ns/hpas/:name` | 更新 HPA |

#### 工作流 `/api/v1/workflows`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/workflows` | 工作流列表 |
| `GET` | `/workflows/:id` | 工作流详情 |
| `POST` | `/workflows` | 创建工作流 |
| `PUT` | `/workflows/:id` | 更新工作流 |
| `DELETE` | `/workflows/:id` | 删除工作流 |
| `GET` | `/workflows/check-name/:name` | 名称检查 |
| `GET` | `/workflows/:id/canvas` | 获取画布 |
| `PUT` | `/workflows/:id/canvas` | 保存画布 |
| `POST` | `/workflows/:id/execute` | 启动执行 |
| `GET` | `/workflows/:id/executions` | 执行历史 |
| `GET` | `/workflows/nodes/:nodeId/historical-logs` | 节点历史日志 |

#### 工作流执行 `/api/v1/workflow-executions`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/workflow-executions/:id` | 执行详情 |
| `GET` | `/workflow-executions/:id/nodes` | 节点执行列表 |
| `GET` | `/workflow-executions/:id/nodes/:nodeId/logs` | 节点日志 |
| `GET` | `/workflow-executions/:id/logs` | 流式日志 |

#### 工作流节点 `/api/v1/workflow-nodes`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `POST` | `/workflow-nodes/:nodeId/execute` | 执行单个节点 |

#### 运维操作 `/api/v1`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET/POST` | `/credentials` | 凭证 CRUD |
| `GET/PUT/DELETE` | `/credentials/:id` | 凭证操作 |
| `GET/POST` | `/hosts` | 主机 CRUD |
| `GET/PUT/DELETE` | `/hosts/:id` | 主机操作 |
| `POST` | `/hosts/:id/test` | 测试连接 |
| `POST` | `/hosts/batch-test` | 批量测试 |
| `GET/POST` | `/scripts` | 脚本 CRUD |
| `GET/PUT/DELETE` | `/scripts/:id` | 脚本操作 |
| `GET` | `/executions` | 执行记录列表 |
| `GET` | `/executions/:id` | 执行详情 |
| `POST` | `/executions` | 提交执行 (Admin) |
| `DELETE` | `/executions/:id` | 取消执行 (Admin) |

#### 仪表盘 `/api/v1/dashboard`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/dashboard/online-users` | 在线用户数 |
| `GET` | `/dashboard/online-users-list` | 在线用户列表 |
| `GET` | `/dashboard/active-roles` | 活跃角色数 |
| `GET` | `/dashboard/active-roles-list` | 活跃角色列表 |
| `GET` | `/dashboard/monitoring-nodes` | 监控节点数 |
| `GET` | `/dashboard/execution-stats` | 执行统计 |
| `GET` | `/dashboard/executions-list` | 最近执行列表 |

#### 告警 `/api/v1`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/alert-rules` | 告警规则列表 |
| `GET` | `/alert-rules/:id` | 规则详情 |
| `POST` | `/alert-rules` | 创建规则 |
| `PUT` | `/alert-rules/:id` | 更新规则 |
| `DELETE` | `/alert-rules/:id` | 删除规则 |
| `GET` | `/alert-rules/validate` | 验证 PromQL |
| `GET` | `/alerts` | 告警列表 |
| `POST` | `/alerts` | 创建告警 |
| `PUT` | `/alerts/:id` | 更新告警 |

#### 公告 `/api/v1`

| 方法 | 路径 | 说明 | 权限 |
|-----|------|------|------|
| `GET` | `/announcements` | 公告列表 | Admin |
| `GET` | `/announcements/:id` | 公告详情 | Admin |
| `POST` | `/announcements` | 创建公告 | Admin |
| `PUT` | `/announcements/:id` | 更新公告 | Admin |
| `DELETE` | `/announcements/:id` | 删除公告 | Admin |
| `GET` | `/announcements/active` | 有效公告 | JWT |
| `POST` | `/announcements/:id/read` | 标记已读 | JWT |

#### 监控 `/api/v1/monitoring`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/monitoring/metrics/summary` | 指标汇总 |
| `GET` | `/monitoring/query` | Prometheus 查询 |
| `GET` | `/monitoring/instances` | 监控实例 |
| `GET/POST/PUT/DELETE` | `/monitoring/configs` | Prometheus 配置 CRUD |
| `GET/POST/PUT/DELETE` | `/monitoring/configs/:id` | 配置操作 |

#### 资产 `/api/v1/assets`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET/POST` | `/assets/servers` | 服务器 CRUD |
| `GET/PUT/DELETE` | `/assets/servers/:id` | 服务器操作 |
| `GET/POST` | `/assets/services` | 服务 CRUD |
| `PUT/DELETE` | `/assets/services/:id` | 服务操作 |
| `GET/POST` | `/assets/tags` | 标签 CRUD |
| `DELETE` | `/assets/tags/:id` | 删除标签 |

#### 菜单 `/api/v1`

| 方法 | 路径 | 说明 |
|-----|------|------|
| `GET` | `/menus` | 菜单列表 |

#### 实时通信

| 类型 | 路径 | 说明 |
|-----|------|------|
| WebSocket | `/ws/execution/:executionId` | 执行日志流 (需 JWT query token) |
| SSE | `/api/v1/sse/metrics` | 指标推送 (需 JWT) |

---

## 响应格式

所有 API 遵循统一响应格式:

```json
{
  "code": 0,
  "message": "success",
  "data": { ... }
}
```

分页响应:
```json
{
  "code": 0,
  "message": "success",
  "data": {
    "items": [...],
    "total": 100,
    "page": 1,
    "pageSize": 20
  }
}
```

---

## 数据库表结构

数据库: MySQL 8.0
引擎: InnoDB
字符集: utf8mb4

### 1. users (用户表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 用户ID |
| email | VARCHAR(255) | UNIQUE, NOT NULL | 邮箱(唯一) |
| username | VARCHAR(100) | NOT NULL | 用户名 |
| password | VARCHAR(255) | NOT NULL | 密码(bcrypt哈希) |
| role_id | BIGINT UNSIGNED | FOREIGN KEY, INDEX | 关联角色 |
| is_active | BOOLEAN | DEFAULT true | 是否激活 |
| status | ENUM('pending','approved','rejected') | DEFAULT 'pending' | 账号状态 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 2. roles (角色表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 角色ID |
| name | VARCHAR(100) | UNIQUE, NOT NULL | 角色名称 |
| description | VARCHAR(255) | | 角色描述 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 3. menus (菜单表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 菜单ID |
| name | VARCHAR(100) | NOT NULL | 菜单名称 |
| path | VARCHAR(255) | | 路由路径 |
| icon | VARCHAR(100) | | 图标名称 |
| parent_id | BIGINT UNSIGNED | DEFAULT 0, INDEX | 父菜单ID |
| sort_order | INT | DEFAULT 0 | 排序 |
| is_active | BOOLEAN | DEFAULT true | 是否启用 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 4. audit_logs (审计日志表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 日志ID |
| user_id | BIGINT UNSIGNED | FOREIGN KEY, INDEX, NOT NULL | 操作用户 |
| action | VARCHAR(10) | NOT NULL | 操作类型(GET/POST/PUT/DELETE) |
| target | VARCHAR(255) | NOT NULL | 操作目标 |
| request_body | TEXT | | 请求体 |
| status | INT | NOT NULL | HTTP状态码 |
| duration | BIGINT | | 耗时(毫秒) |
| created_at | TIMESTAMP | | 创建时间 |

### 5. password_resets (密码重置表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY | ID |
| user_id | BIGINT UNSIGNED | FOREIGN KEY | 关联用户 |
| token | VARCHAR(255) | UNIQUE | 重置令牌 |
| expires_at | TIMESTAMP | | 过期时间 |

### 6. credentials (SSH凭证表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 凭证ID |
| name | VARCHAR(100) | INDEX, NOT NULL | 凭证名称 |
| type | ENUM('password','private_key') | NOT NULL | 凭证类型 |
| username | VARCHAR(100) | NOT NULL | 用户名 |
| secret | TEXT | NOT NULL | 加密存储的密码/私钥(AES) |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 7. hosts (主机表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 主机ID |
| name | VARCHAR(100) | NOT NULL | 主机名称 |
| hostname | VARCHAR(255) | INDEX, NOT NULL | 主机名/IP |
| port | INT | DEFAULT 22 | SSH端口 |
| tags | JSON | | 标签数组 |
| default_cred_id | BIGINT UNSIGNED | | 默认关联凭证ID |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 8. host_credentials (主机-凭证关联表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| host_id | BIGINT UNSIGNED | PRIMARY KEY | 主机ID |
| credential_id | BIGINT UNSIGNED | PRIMARY KEY | 凭证ID |
| priority | INT | DEFAULT 0 | 优先级(越小越高) |

### 9. scripts (脚本表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 脚本ID |
| name | VARCHAR(100) | INDEX, NOT NULL | 脚本名称 |
| description | TEXT | | 脚本描述 |
| interpreter | VARCHAR(20) | NOT NULL | 解释器(bash/sh/python3) |
| content | TEXT | NOT NULL | 脚本内容 |
| size | BIGINT | | 脚本大小(字节) |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 10. executions (脚本执行记录表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 记录ID |
| execution_id | VARCHAR(32) | UNIQUE INDEX, NOT NULL | 执行ID(UUID) |
| script_id | BIGINT UNSIGNED | FOREIGN KEY, NOT NULL | 关联脚本 |
| hosts | JSON | NOT NULL | 目标主机ID数组 |
| status | ENUM('pending','running','success','failed','partial','cancelled') | DEFAULT 'pending' | 执行状态 |
| mode | VARCHAR(20) | DEFAULT 'serial' | 执行模式(serial/parallel) |
| created_by | BIGINT UNSIGNED | NOT NULL | 创建人 |
| created_at | TIMESTAMP | | 创建时间 |
| started_at | TIMESTAMP | | 开始时间 |
| finished_at | TIMESTAMP | | 结束时间 |
| output_summary | TEXT | | 输出摘要 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

**索引**: `idx_executions_created_at_status(created_at, status)`, `idx_executions_script_id(script_id)`

### 11. host_executions (主机执行明细表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 记录ID |
| execution_id | VARCHAR(32) | INDEX, NOT NULL | 关联执行ID |
| host_id | BIGINT UNSIGNED | NOT NULL | 目标主机ID |
| host_name | VARCHAR(255) | | 主机名称(冗余) |
| status | ENUM('pending','running','success','failed','cancelled') | DEFAULT 'pending' | 执行状态 |
| output | TEXT | | 标准输出 |
| error_msg | TEXT | | 错误信息 |
| started_at | TIMESTAMP | | 开始时间 |
| finished_at | TIMESTAMP | | 结束时间 |
| exit_code | INT | | 退出码 |
| created_at | TIMESTAMP | | 创建时间 |

### 12. k8s_clusters (Kubernetes集群表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 集群ID |
| name | VARCHAR(100) | INDEX, NOT NULL | 集群名称 |
| labels | JSON | | 标签数组 |
| server | VARCHAR(255) | | API Server地址 |
| status | ENUM('pending','online','offline') | DEFAULT 'pending' | 连接状态 |
| kubeconfig | TEXT | NOT NULL | 加密存储的kubeconfig |
| created_by | BIGINT UNSIGNED | | 创建人 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 13. cluster_users (集群用户权限表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY | ID |
| user_id | BIGINT UNSIGNED | UNIQUE INDEX (user_id, cluster_id), NOT NULL | 用户ID |
| cluster_id | BIGINT UNSIGNED | UNIQUE INDEX (user_id, cluster_id), NOT NULL | 集群ID |
| role | ENUM('viewer','operator','admin') | DEFAULT 'viewer', NOT NULL | 集群角色 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

### 14. workflows (工作流表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 工作流ID |
| name | VARCHAR(255) | UNIQUE INDEX, NOT NULL | 工作流名称 |
| description | TEXT | | 工作流描述 |
| status | ENUM('draft','running','completed','failed') | DEFAULT 'draft' | 状态 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 15. workflow_nodes (工作流节点表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 节点ID |
| workflow_id | BIGINT UNSIGNED | INDEX, NOT NULL | 所属工作流 |
| node_type | VARCHAR(50) | NOT NULL | 节点类型(如: shellScript) |
| data | JSON | NOT NULL | 节点配置数据 |
| position_x | DOUBLE | | 画布X坐标 |
| position_y | DOUBLE | | 画布Y坐标 |
| order_index | INT | DEFAULT 0 | 排序索引 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

### 16. workflow_edges (工作流连线表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 连线ID |
| workflow_id | BIGINT UNSIGNED | INDEX, NOT NULL | 所属工作流 |
| source_node_id | BIGINT UNSIGNED | NOT NULL | 源节点ID |
| target_node_id | BIGINT UNSIGNED | NOT NULL | 目标节点ID |
| edge_type | VARCHAR(50) | DEFAULT 'smoothstep' | 连线类型 |
| animated | BOOLEAN | DEFAULT true | 是否动画 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

### 17. workflow_executions (工作流执行记录表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 执行ID |
| workflow_id | BIGINT UNSIGNED | INDEX, NOT NULL | 关联工作流 |
| status | ENUM('pending','running','completed','failed') | DEFAULT 'pending' | 执行状态 |
| current_node_id | BIGINT UNSIGNED | | 当前执行节点 |
| started_at | TIMESTAMP | | 开始时间 |
| completed_at | TIMESTAMP | | 结束时间 |
| result | TEXT | | 执行结果 |
| created_by | BIGINT UNSIGNED | NOT NULL | 创建人 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |

### 18. workflow_node_executions (工作流节点执行明细表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 记录ID |
| execution_id | BIGINT UNSIGNED | INDEX, FOREIGN KEY, NOT NULL | 关联执行 |
| node_id | BIGINT UNSIGNED | INDEX, NOT NULL | 节点ID |
| node_name | VARCHAR(255) | | 节点名称 |
| status | VARCHAR(20) | DEFAULT 'pending' | 执行状态 |
| started_at | TIMESTAMP | | 开始时间 |
| completed_at | TIMESTAMP | | 结束时间 |
| exit_code | INT | | 退出码 |
| error_message | TEXT | | 错误信息 |
| created_at | TIMESTAMP | NOT NULL | 创建时间 |
| updated_at | TIMESTAMP | NOT NULL | 更新时间 |

### 19. workflow_execution_logs (工作流执行日志表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 日志ID |
| execution_id | BIGINT UNSIGNED | INDEX, NOT NULL | 关联执行 |
| node_id | BIGINT UNSIGNED | NOT NULL | 节点ID |
| node_name | VARCHAR(255) | | 节点名称 |
| log_content | TEXT | | 日志内容 |
| log_type | VARCHAR(20) | | 日志类型(stdout/stderr/info/error) |
| exit_code | INT | | 退出码 |
| timestamp | TIMESTAMP | | 时间戳 |

### 20. alert_rules (告警规则表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 规则ID |
| name | VARCHAR(255) | NOT NULL | 规则名称 |
| expr | TEXT | NOT NULL | PromQL表达式 |
| for_duration | VARCHAR(50) | | 触发等待时间(如: 5m) |
| severity | VARCHAR(20) | NOT NULL, DEFAULT 'warning' | 严重级别(critical/warning/info) |
| labels | JSON | | 标签(键值对) |
| annotations | JSON | | 注解(键值对) |
| description | TEXT | | 规则描述 |
| enabled | TINYINT(1) | DEFAULT true, NOT NULL | 是否启用 |
| env | VARCHAR(50) | INDEX, NOT NULL, DEFAULT 'production' | 环境(dev/staging/prod) |
| created_by | VARCHAR(100) | | 创建人 |
| created_at | DATETIME(3) | | 创建时间 |
| updated_at | DATETIME(3) | | 更新时间 |
| deleted_at | DATETIME(3) | INDEX | 软删除 |

### 21. alerts (告警记录表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 告警ID |
| name | VARCHAR(255) | NOT NULL | 告警名称 |
| status | ENUM('firing','acknowledged','resolved') | DEFAULT 'firing' | 告警状态 |
| severity | VARCHAR(20) | | 严重级别 |
| labels | JSON | | 标签 |
| annotations | JSON | | 注解 |
| starts_at | TIMESTAMP | | 触发时间 |
| acknowledged_by | BIGINT UNSIGNED | | 确认人 |
| acknowledged_at | TIMESTAMP | | 确认时间 |
| resolved_at | TIMESTAMP | | 解决时间 |
| fingerprint | VARCHAR(255) | INDEX | 指纹(去重) |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 22. prometheus_configs (Prometheus配置表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 配置ID |
| name | VARCHAR(100) | NOT NULL | 配置名称 |
| environment | VARCHAR(20) | UNIQUE, NOT NULL | 环境(dev/staging/prod) |
| cluster_id | BIGINT UNSIGNED | NOT NULL, DEFAULT 1 | 关联K8s集群 |
| url | VARCHAR(500) | NOT NULL | Prometheus URL |
| grafana_url | VARCHAR(500) | | Grafana URL |
| description | TEXT | | 配置描述 |
| labels | JSON | | 标签 |
| is_default | BOOLEAN | DEFAULT false | 是否默认 |
| created_by | BIGINT UNSIGNED | NOT NULL | 创建人 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 23. announcements (公告表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 公告ID |
| title | VARCHAR(255) | NOT NULL | 公告标题 |
| content | TEXT | NOT NULL | 公告内容 |
| priority | ENUM('normal','high','urgent') | DEFAULT 'normal' | 优先级 |
| is_pinned | BOOLEAN | DEFAULT false | 是否置顶 |
| start_time | TIMESTAMP | | 开始时间 |
| expired_at | TIMESTAMP | | 过期时间 |
| created_by | BIGINT UNSIGNED | NOT NULL | 创建人 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 24. user_announcement_reads (用户公告阅读记录表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY | ID |
| user_id | BIGINT UNSIGNED | | 用户ID |
| announcement_id | BIGINT UNSIGNED | | 公告ID |
| read_at | TIMESTAMP | | 阅读时间 |

### 25. servers (服务器资产表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 服务器ID |
| hostname | VARCHAR(255) | NOT NULL | 主机名 |
| ip | VARCHAR(45) | INDEX, NOT NULL | IP地址 |
| status | ENUM('online','offline','maintenance') | DEFAULT 'offline' | 状态 |
| idc | VARCHAR(100) | | 机房 |
| cpu_cores | INT | | CPU核心数 |
| memory_gb | INT | | 内存大小(GB) |
| disk_gb | INT | | 磁盘大小(GB) |
| os | VARCHAR(100) | | 操作系统 |
| tags | JSON | | 标签 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 26. services (服务资产表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 服务ID |
| name | VARCHAR(255) | NOT NULL | 服务名称 |
| type | ENUM('web','database','cache','queue','storage','other') | NOT NULL | 服务类型 |
| port | INT | | 端口 |
| status | ENUM('running','stopped','warning','unknown') | DEFAULT 'unknown' | 状态 |
| version | VARCHAR(50) | | 版本 |
| server_id | BIGINT UNSIGNED | FOREIGN KEY, INDEX | 关联服务器 |
| tags | JSON | | 标签 |
| metadata | JSON | | 元数据 |
| created_at | TIMESTAMP | | 创建时间 |
| updated_at | TIMESTAMP | | 更新时间 |
| deleted_at | TIMESTAMP | INDEX, SOFT DELETE | 软删除 |

### 27. asset_tags (资产标签表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY, AUTO_INCREMENT | 标签ID |
| name | VARCHAR(100) | UNIQUE, NOT NULL | 标签名称 |
| color | VARCHAR(20) | DEFAULT '#1890ff' | 标签颜色 |
| created_at | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | 创建时间 |

### 28. server_tag_relations (服务器-标签关联表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| server_id | BIGINT UNSIGNED | PRIMARY KEY, FOREIGN KEY | 服务器ID |
| tag_id | BIGINT UNSIGNED | PRIMARY KEY, FOREIGN KEY | 标签ID |

### 29. service_tag_relations (服务-标签关联表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| service_id | BIGINT UNSIGNED | PRIMARY KEY, FOREIGN KEY | 服务ID |
| tag_id | BIGINT UNSIGNED | PRIMARY KEY, FOREIGN KEY | 标签ID |

### 30. user_approvals (用户审批记录表)

| 字段 | 类型 | 约束 | 说明 |
|-----|------|------|------|
| id | BIGINT UNSIGNED | PRIMARY KEY | ID |
| user_id | BIGINT UNSIGNED | | 用户ID |
| action | VARCHAR(50) | | 审批动作 |
| status | VARCHAR(20) | | 状态 |
| reviewed_by | BIGINT UNSIGNED | | 审批人 |
| reviewed_at | TIMESTAMP | | 审批时间 |
| comment | TEXT | | 审批意见 |

---

## 认证与授权

- **JWT**: 访问令牌 (Access Token) + Refresh Token
- **RBAC**: Casbin 实现的角色权限控制
- **密码**: bcrypt 哈希存储
- **凭证**: AES 加密存储

---

## 配置说明

配置文件: `config.yaml`

主要配置项:
- 数据库连接 (MySQL 8.0)
- Redis 连接
- JWT 密钥
- AES 密钥 (凭证加密)
- SSH 最大并发数
