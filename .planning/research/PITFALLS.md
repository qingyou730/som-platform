# Pitfalls Research: SOM-Platform

**Domain:** 公司级运维自动化统一入口平台
**Researched:** 2026-04-21
**Confidence:** MEDIUM

## Critical Pitfalls

### Pitfall 1: 集成层过度工程化
**What:** 初期就试图构建通用集成框架，反而每新增一个集成更难
**Prevention:** 简单优先，每个工具独立对接，第3个以上集成出现重复模式时才抽象
**Phase:** Phase 1 必须明确"简单优先"原则

### Pitfall 2: RBAC 权限模型设计过晚
**What:** 先实现功能再加权限，后期大量改造
**Prevention:** Phase 1 就设计基础RBAC，每个API从第一天就挂鉴权中间件
**Phase:** Phase 1 必须包含基础RBAC

### Pitfall 3: 自动化操作缺乏安全护栏
**What:** "一键触发"没有安全保护，平台变成"一键搞崩生产环境"
**Prevention:** 所有操作必须有确认、审批、审计三重保护
**Phase:** Phase 2 实现自动化触发时必须包含安全机制

### Pitfall 4: 外部服务故障级联
**What:** Jenkins/Prometheus/企微故障拖垮整个平台
**Prevention:** 每个外部调用必须有超时，引入熔断器，前端独立加载
**Phase:** Phase 1 基础架构必须包含超时和降级策略

### Pitfall 5: 实时数据推送的连接风暴
**What:** 50-200用户WebSocket连接数和推送频率导致资源耗尽
**Prevention:** 后端聚合推送，考虑SSE替代，推送频率控制(5-10秒更新)
**Phase:** Phase 2 实现监控看板时必须考虑连接管理

## Moderate Pitfalls

### Pitfall 6: 资产数据陈旧
**Prevention:** 优先从K8s API自动同步，提供"数据新鲜度"指标
**Phase:** Phase 3

### Pitfall 7: 企微审批对接隐含复杂度
**Prevention:** 预留2-3周专门时间，设计审批状态机，处理回调幂等性
**Phase:** Phase 2

### Pitfall 8: 前端状态管理混乱
**Prevention:** React Query统一数据获取，WebSocket和REST数据统一管理
**Phase:** Phase 1

### Pitfall 9: API响应格式不一致
**Prevention:** 第一个API就强制 `{code, message, data}` 格式
**Phase:** Phase 1

### Pitfall 10: 没有审计日志
**Prevention:** Phase 1 创建审计日志表，中间件自动记录所有写操作
**Phase:** Phase 1

### Pitfall 11: 配置管理与环境差异
**Prevention:** 外部服务地址通过配置文件/环境变量管理
**Phase:** Phase 1

## Phase-Specific Warnings

| Phase | Topic | Mitigation |
|-------|-------|------------|
| Phase 1 | 集成框架过度设计 | 简单优先，每个工具独立对接 |
| Phase 1 | RBAC设计过晚 | 第一个API就挂鉴权中间件 |
| Phase 1 | 没有审计日志 | 中间件自动记录写操作 |
| Phase 2 | WebSocket连接风暴 | SSE+聚合推送+Redis缓存 |
| Phase 2 | Jenkins状态同步 | 轮询+Webhook双模式 |
| Phase 2 | 企微审批复杂度 | 预留专门时间，设计状态机 |
| Phase 2 | 操作缺乏安全护栏 | 确认+审批+审计三重保护 |
| Phase 3 | 资产数据陈旧 | 自动同步为主 |
| Phase 3 | 告警风暴 | 去重+聚合+抑制规则 |
| Phase 4 | 状态管理混乱 | React Query统一管理 |
| Phase 4 | K8s部署配置 | Helm/Kustomize + GitOps |

---
*Generated: 2026-04-21*