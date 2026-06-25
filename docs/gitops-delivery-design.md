# GitOps 应用交付模块设计

本文档描述 SOM-Platform 新增“应用交付 / GitOps 发布”模块的目标架构、数据模型、权限边界和开发阶段。该模块作为独立菜单建设，不依赖现有 Kubernetes 菜单；后续可逐步替代大部分 Argo CD UI 使用场景。

## 目标

```text
SOM-Platform 负责项目、环境、集群接入、发布申请、审批、部署操作和审计。
GitLab MR 负责配置变更审查和合并。
GitOps 仓库保存最终声明式部署配置。
Argo CD 负责同步、差异、健康状态和资源动作。
Argo Rollouts 负责灰度发布、promote、abort、retry 等发布动作。
业务集群只运行实际业务资源。
```

## 基本约定

- 多团队、多项目共用同一个 SOM-Platform。
- 一个业务项目对应一个 GitOps 仓库。
- UAT 和 PROD 都走发布申请、审批和 GitLab MR。
- UAT 默认 1 人审批并允许单人自审跑通测试闭环，PROD 默认多人审批且禁止自审。
- 每个项目自己接入业务集群。
- 第一版只开放 `rollout-service` 模板，多模板能力在数据结构中保留。
- Secret 第一版按普通配置录入和提交，但 UI 必须脱敏展示并保留审计。
- Chart 不再长期引用 `master`，服务实例必须记录使用的 chart version/tag。
- 回滚通过 Git commit/MR 完成，不直接执行 Kubernetes 回滚。
- SOM-Platform 最终替代大部分 Argo CD Dashboard 操作。

## 推荐 GitOps 仓库结构

```text
gitops-<project>/
  argocd/
    projects/
    applications/
    rbac/
  clusters/
    uat/
      kustomization.yaml
      <service>-application.yaml
    prod/
      kustomization.yaml
      <service>-application.yaml
  apps/
    <service>/
      values-uat.yaml
      values-prod.yaml
```

当前已存在的单环境仓库可以继续测试；平台化前建议演进为一个项目一个仓库、仓库内按环境划分。

## 核心流程

### 项目接入

```text
创建 Delivery Project
  -> 绑定 GitLab 仓库
  -> 绑定 Argo CD 地址和平台服务账号
  -> 创建环境 uat/prod
  -> 配置每个环境的目标 cluster name、namespace、分支和审批策略
  -> 在环境列表点击“初始化”
  -> 平台生成 AppProject、root Application、clusters/<env>/kustomization.yaml
  -> 平台创建 GitLab MR
```

### 集群接入

```text
平台生成接入 YAML
  -> 用户到目标业务集群手工 apply
  -> YAML 创建受限 ServiceAccount、Role、RoleBinding
  -> 用户按平台展示的 kubectl 命令导出 server、token、caData
  -> 用户把 server、token、caData 回填平台
  -> SOM 调用 Argo CD API 注册 cluster
  -> 平台记录 Argo CD cluster name 和健康检查结果
```

UI 操作上分为两步：

```text
1. 在“集群接入”中新建集群记录，状态为 pending
2. 在列表点击“接入 YAML”，复制 YAML 到业务集群执行
3. 执行页面给出的 token/server/caData 命令
4. 点击“注册”，回填 server、token、caData，由平台注册到 Argo CD
5. 注册成功后集群状态变为 ready
```

集群接入不应该默认使用长期 cluster-admin。第一版推荐最小权限范围：

```text
允许管理：
  argoproj.io/Rollout
  Service
  ConfigMap
  Secret
  PersistentVolumeClaim
  ServiceAccount

允许只读：
  Pod
  Pod/log
  Event

默认不允许：
  Node
  Namespace 删除
  ClusterRole
  ClusterRoleBinding
  CRD 修改
```

环境初始化生成的 AppProject 应收敛 `sourceRepos` 和资源白名单：

```text
sourceRepos:
  当前业务 GitOps 仓库
  已启用模板的 chart 仓库

namespaceResourceWhitelist:
  ConfigMap
  Secret
  PersistentVolumeClaim
  Service
  ServiceAccount
  argoproj.io/Application
  argoproj.io/Rollout
```

### 服务接入

```text
选择项目和环境
  -> 选择模板 rollout-service 和 chart version
  -> 填写服务名、镜像、端口、资源、探针、环境变量、Secret、PVC
  -> 平台生成 values-<env>.yaml 和 <service>-application.yaml
  -> 平台生成/追加 clusters/<env>/kustomization.yaml
  -> 创建 GitLab MR
  -> 审批通过并合并
  -> root Application 创建子 Application
```

当前第一版 UI 已提供“服务实例 -> 接入服务”向导。用户无需手写 YAML，平台会创建服务实例和首次接入发布单，发布单内包含：

```text
apps/<service>/values-<env>.yaml
clusters/<env>/<service>-application.yaml
clusters/<env>/kustomization.yaml
```

子 Application 采用 Argo CD multi-source 方式：

```text
source 1: template 仓库中的 Helm chart，例如 charts/rollout-service
source 2: 当前业务 GitOps 仓库，作为 values 引用源
valueFiles: $values/apps/<service>/values-<env>.yaml
```

因此模板逻辑、Rollout/Service/PVC/ConfigMap/Secret 等资源结构由 template 仓库维护；业务仓库只保存每个服务、每个环境实际传入的 values，以及 root/子 Application 声明。

接入服务的标准字段覆盖单端口服务；高级场景通过 YAML 片段补充，支持：

```text
image.pullSecrets
service.partOf
container.env
container.ports
servicePort.ports
startupProbe
volumeMounts
volumes
pod 高级配置
```

进入发布详情后，按“提交审批 -> 审批通过 -> 创建 MR”推进即可。

### 发布申请

```text
选择服务实例
  -> 修改镜像 tag 或 values 字段
  -> 平台生成 diff
  -> 创建独立发布审批单
  -> 审批通过后，用用户 GitLab OAuth 身份创建 MR
  -> MR 合并后进入待同步状态
  -> 平台调用 Argo CD sync
  -> Rollout 进入灰度
  -> 平台支持 promote / promote-full / abort / retry
  -> 记录发布结果
```

如果当前登录体系暂未接 GitLab OAuth，第一阶段可以先用平台机器人 token 创建 MR，并在发布单记录真实申请人；OAuth 接入后再切换为用户身份。

### 回滚

```text
选择历史成功发布
  -> 平台生成 revert/change MR
  -> 走审批
  -> 合并
  -> Argo CD sync
  -> Rollout 生效
```

不建议绕过 Git 直接使用 Argo CD history rollback，否则 GitOps 最终状态会和运行状态不一致。

## 状态来源

```text
声明式配置：GitOps 仓库
审批状态：SOM-Platform 数据库
MR 状态：GitLab
同步/健康状态：Argo CD
Rollout 状态：Argo CD resource tree + Rollout action/status
操作审计：SOM-Platform delivery_operations + GitLab commit/MR + Argo CD history
```

## Argo CD API 能力

后端建议直接调用 Argo CD API，不包装 CLI。需要封装：

```text
Repository:
  add/check/list

Cluster:
  add/check/list

Application:
  list/get/diff/history/resources/sync/terminate

Rollout actions:
  promote
  promote-full
  abort
  retry
  restart

Project:
  create/update/get
```

Rollout 操作需要 Argo CD RBAC 支持：

```text
applications action/argoproj.io/Rollout/promote
applications action/argoproj.io/Rollout/promote-full
applications action/argoproj.io/Rollout/abort
applications action/argoproj.io/Rollout/retry
applications action/argoproj.io/Rollout/restart
```

## GitLab 集成

第一版需要：

```text
读取仓库文件
创建分支
提交 values/application 变更
创建 MR
查询 MR 状态
检测冲突
获取 commit 信息
```

正式方案使用用户 GitLab OAuth 身份创建 MR。OAuth 未完成前，可以用平台机器人账号过渡，但发布单和 MR 描述必须写入真实申请人和审批链路。

## 前端页面

第一阶段菜单建议：

```text
应用交付
  项目与环境
  集群接入
  模板管理
  服务实例
  发布单
  操作审计
```

页面要共享同一套后端数据契约，避免前端直接理解 GitOps 目录细节。

## 第一阶段 API

后端第一阶段提供基础数据契约，路径统一放在 `/api/v1/delivery` 下：

```text
GET  /delivery/projects
GET  /delivery/projects/:id
POST /delivery/projects

GET  /delivery/environments?projectId=
POST /delivery/environments
POST /delivery/environments/:id/bootstrap

GET  /delivery/clusters?projectId=
POST /delivery/clusters
POST /delivery/clusters/onboarding-yaml

GET  /delivery/templates
POST /delivery/templates

GET  /delivery/apps?projectId=&environmentId=
GET  /delivery/apps/:id
GET  /delivery/apps/:id/argocd-status
POST /delivery/apps
POST /delivery/apps/onboard
POST /delivery/apps/:id/sync
POST /delivery/apps/:id/rollout-actions/:action

GET  /delivery/releases?appId=&environmentId=&status=
GET  /delivery/releases/:id
POST /delivery/releases
POST /delivery/releases/:id/submit
POST /delivery/releases/:id/approve
POST /delivery/releases/:id/reject
POST /delivery/releases/:id/merge-request
POST /delivery/releases/:id/refresh-merge-request
POST /delivery/releases/:id/refresh-runtime-status

GET  /delivery/approvals?releaseId=
GET  /delivery/operations?releaseId=&appId=
```

当前实现已经覆盖 SOM-Platform 内部元数据闭环，并接入 GitLab 创建 commit/MR、Argo CD Application 状态查询、sync 和 Rollout action。后续重点是补齐 MR 合并状态回写、Argo CD/Rollout 状态轮询、权限策略细化和 Secret 脱敏治理。

## 开发阶段

### Phase 1：模型和只读视图

- 新增 Delivery 数据模型和迁移。
- 新增后端路由骨架。
- 项目、环境、模板、服务实例只读/基础 CRUD。
- Argo CD Application 状态只读查询。

### Phase 2：GitLab MR 发布

- values 表单。
- YAML 生成和 diff。
- 创建发布单。
- 创建 GitLab 分支和 MR。
- MR 冲突检测。

### Phase 3：独立审批流

- UAT/PROD 独立审批策略。
- 审批人、审批结果、审批意见。
- 禁止自审配置。
- MR 合并前检查审批状态。

### Phase 4：Argo CD 和 Rollout 操作

- Sync。
- promote / promote-full / abort / retry / restart。
- 发布详情实时状态。
- 操作审计。

### Phase 5：回滚和平台化完善

- 基于历史成功发布生成回滚 MR。
- 多模板 UI。
- Secret 脱敏和二次确认。
- 权限细化和审计报表。
