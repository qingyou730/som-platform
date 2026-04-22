# Requirements: SOM-Platform

**Defined:** 2026-04-21
**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题

## v1 Requirements

Requirements for initial release. Each maps to roadmap phases.

### Authentication

- [ ] **AUTH-01**: 用户可以用邮箱和密码注册账号
- [ ] **AUTH-02**: 用户可以用邮箱和密码登录
- [ ] **AUTH-03**: 用户可以重置密码（通过邮箱验证）
- [ ] **AUTH-04**: 用户登录状态在浏览器刷新后保持
- [ ] **AUTH-05**: 用户可以从任何页面退出登录

### Authorization

- [ ] **AUTHZ-01**: 系统支持基于角色的权限控制(RBAC)
- [ ] **AUTHZ-02**: 不同角色看到不同的菜单项
- [ ] **AUTHZ-03**: 不同角色有不同的操作权限
- [ ] **AUTHZ-04**: 预留LDAP认证接口（v2实现）

### Monitoring Dashboard

- [x] **MON-01**: 展示Prometheus关键指标摘要（CPU、内存、磁盘、网络）
- [x] **MON-02**: 支持跳转到Grafana详细看板
- [x] **MON-03**: 展示和管理来自Alertmanager的告警信息
- [x] **MON-04**: 告警支持确认和处理状态标记
- [x] **MON-05**: 监控数据实时更新（WebSocket/SSE）

### Asset Management

- [x] **ASSET-01**: 管理服务器基本信息（名称、IP、状态）
- [x] **ASSET-02**: 管理服务基本信息（名称、类型、状态）
- [x] **ASSET-03**: 支持资产的增删改查操作
- [x] **ASSET-04**: 资产支持分组/标签管理

### System Foundation

- [ ] **SYS-01**: 记录所有写操作的审计日志（操作人/时间/类型/目标/结果）
- [ ] **SYS-02**: 可配置的侧边栏导航菜单
- [ ] **SYS-03**: 统一的API响应格式 {code, message, data}
- [ ] **SYS-04**: 外部服务调用超时和熔断保护
- [x] **SYS-05**: 支持K8s部署配置

### UI/UX

- [ ] **UI-01**: 前端界面风格类似阿里云控制台
- [ ] **UI-02**: 响应式布局，支持不同屏幕尺寸
- [ ] **UI-03**: 统一的加载状态和错误处理展示

## v2 Requirements

Deferred to future release. Tracked but not in current roadmap.

### CI/CD Integration

- **CICD-01**: 展示Jenkins构建历史和状态
- **CICD-02**: 从平台触发Jenkins构建
- **CICD-03**: 实时展示构建进度
- **CICD-04**: 构建结果通知（企微）

### Approval Workflow

- **APPR-01**: 对接企微审批API
- **APPR-02**: 创建和查看审批状态
- **APPR-03**: 审批状态变更通知

### Automation Operations

- **AUTO-01**: 预定义运维任务的触发
- **AUTO-02**: 运维操作的审批保护
- **AUTO-03**: 运维任务执行日志查看
- **AUTO-04**: 运维操作模板管理

### Enhanced Features

- **ENH-01**: 个性化仪表盘（拖拽式）
- **ENH-02**: K8s资源概览（Pod/Deployment/Service）
- **ENH-03**: 多环境支持（开发/测试/生产）
- **ENH-04**: LDAP认证实现

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| 移动端APP | v1专注Web端，企微通知触达移动端 |
| 多租户支持 | 面向单一公司，预留扩展性 |
| 重造Prometheus/Grafana UI | 已有优秀前端，仅做跳转展示 |
| 重造Jenkins UI | 已有优秀前端，展示概览+跳转详情 |
| 完整CMDB | 范围过大，基础资产管理即可 |
| 复杂ITSM/ITIL | 中型公司不需要 |
| 日志聚合平台 | 已有ELK/Loki，跳转已有系统 |
| 插件系统 | 架构复杂度过高，模块化设计后期扩展 |
| 国际化 | 单一公司中文即可 |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| AUTH-01 | Phase 1 | Pending |
| AUTH-02 | Phase 1 | Pending |
| AUTH-03 | Phase 1 | Pending |
| AUTH-04 | Phase 1 | Pending |
| AUTH-05 | Phase 1 | Pending |
| AUTHZ-01 | Phase 1 | Pending |
| AUTHZ-02 | Phase 1 | Pending |
| AUTHZ-03 | Phase 1 | Pending |
| AUTHZ-04 | Phase 1 | Pending |
| MON-01 | Phase 2 | Complete |
| MON-02 | Phase 2 | Complete |
| MON-03 | Phase 2 | Complete |
| MON-04 | Phase 2 | Complete |
| MON-05 | Phase 2 | Complete |
| ASSET-01 | Phase 2 | Complete |
| ASSET-02 | Phase 2 | Complete |
| ASSET-03 | Phase 2 | Complete |
| ASSET-04 | Phase 2 | Complete |
| SYS-01 | Phase 1 | Pending |
| SYS-02 | Phase 1 | Pending |
| SYS-03 | Phase 1 | Pending |
| SYS-04 | Phase 1 | Pending |
| SYS-05 | Phase 2 | Complete |
| UI-01 | Phase 1 | Pending |
| UI-02 | Phase 1 | Pending |
| UI-03 | Phase 1 | Pending |

**Coverage:**
- v1 requirements: 26 total
- Mapped to phases: 26
- Unmapped: 0

---
*Requirements defined: 2026-04-21*
*Last updated: 2026-04-21 after roadmap creation (2-phase structure)*
