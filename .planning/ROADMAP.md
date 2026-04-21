# Roadmap: SOM-Platform

**Project:** 运维自动化统一入口平台
**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角的问题
**Granularity:** coarse
**Total v1 Requirements:** 26

## Phases

- [ ] **Phase 1: Foundation & Auth** - 认证授权、RBAC、审计日志、UI框架，建立平台基础能力
- [ ] **Phase 2: Core Platform & Production** - Prometheus监控集成、告警管理、资产管理、K8s部署就绪

## Phase Details

### Phase 1: Foundation & Auth
**Goal**: 平台具备完整的用户认证、权限控制和统一界面，所有后续功能的基础已就绪
**Depends on**: Nothing
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, AUTHZ-01, AUTHZ-02, AUTHZ-03, AUTHZ-04, SYS-01, SYS-02, SYS-03, SYS-04, UI-01, UI-02, UI-03
**Success Criteria** (what must be TRUE):
  1. 用户可以注册账号并用邮箱密码登录，登录状态在浏览器刷新后保持，可从任意页面退出
  2. 系统基于角色控制权限，不同角色看到不同菜单项和不同操作入口
  3. 所有写操作被记录为审计日志（操作人、时间、类型、目标、结果）
  4. 界面风格统一（类阿里云控制台），支持不同屏幕尺寸，加载状态和错误提示一致
  5. API响应统一为{code, message, data}格式，外部服务调用具备超时和熔断保护
  6. 认证模块预留LDAP集成接口，架构支持后续扩展
**Plans**: TBD
**UI hint**: yes

### Phase 2: Core Platform & Production
**Goal**: 平台集成Prometheus监控和资产管理，具备K8s部署能力，用户可在平台上查看基础设施状态
**Depends on**: Phase 1
**Requirements**: MON-01, MON-02, MON-03, MON-04, MON-05, ASSET-01, ASSET-02, ASSET-03, ASSET-04, SYS-05
**Success Criteria** (what must be TRUE):
  1. 用户可以在看板上查看CPU、内存、磁盘、网络等关键基础设施指标
  2. 用户可以从平台跳转到Grafana查看详细监控数据
  3. 用户可以查看来自Alertmanager的告警列表，支持确认和标记处理状态
  4. 监控数据通过WebSocket/SSE实时更新，无需手动刷新
  5. 用户可以管理服务器和服务资产信息，支持增删改查和分组标签
  6. 平台可部署到Kubernetes环境并正常运行
**Plans**: TBD
**UI hint**: yes

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation & Auth | 0/0 | Not started | - |
| 2. Core Platform & Production | 0/0 | Not started | - |

## Coverage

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
| MON-01 | Phase 2 | Pending |
| MON-02 | Phase 2 | Pending |
| MON-03 | Phase 2 | Pending |
| MON-04 | Phase 2 | Pending |
| MON-05 | Phase 2 | Pending |
| ASSET-01 | Phase 2 | Pending |
| ASSET-02 | Phase 2 | Pending |
| ASSET-03 | Phase 2 | Pending |
| ASSET-04 | Phase 2 | Pending |
| SYS-01 | Phase 1 | Pending |
| SYS-02 | Phase 1 | Pending |
| SYS-03 | Phase 1 | Pending |
| SYS-04 | Phase 1 | Pending |
| SYS-05 | Phase 2 | Pending |
| UI-01 | Phase 1 | Pending |
| UI-02 | Phase 1 | Pending |
| UI-03 | Phase 1 | Pending |

**Coverage: 26/26 v1 requirements mapped. No orphans.**

## Deferred to v2

CI/CD集成、审批工作流、自动化运维、增强功能（详见REQUIREMENTS.md v2 Requirements）

---
*Created: 2026-04-21*
