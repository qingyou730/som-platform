# Roadmap: SOM-Platform

## Milestones

- ✅ **v1.0 MVP** — SHIPPED 2026-04-22
- ✅ **v1.1 自动化运维触发** — SHIPPED 2026-04-27
- ✅ **v1.2 K8s 集群管理** — SHIPPED 2026-04-28
- ✅ **v1.3 用户管理与注册审批** — SHIPPED 2026-04-29
- ✅ **v1.4 用户管理 UI 改进** — SHIPPED 2026-05-07
- ✅ **v1.5 Kubernetes 菜单栏全面分页** — SHIPPED 2026-05-08
- 🚧 **v2.0 全链路错误追踪与结构化日志** — IN PROGRESS

## Phases

- [x] **Phase 23: Foundation — Error Infrastructure** - 错误基础设施（Request ID / DomainError / 结构化日志 / Panic Recovery） (completed 2026-05-08)
- [x] **Phase 24: Breaking — Response Format & Frontend** - API响应格式统一 + 前端ErrorBoundary (completed 2026-05-09)
- [x] **Phase 25: Service Migration — External Clients** - K8s/DB/Prometheus/SSH/Redis错误归一化 + Context超时传递 (completed 2026-05-09)
- [x] **Phase 26: Fault Isolation — Graceful Degradation** - 局部错误不扩散 + 超时降级策略 (completed 2026-05-09)

---

## Phase Details

### Phase 23: Foundation — Error Infrastructure
**Goal**: 建立错误追踪基础设施（纯新增，无破坏性变更）
**Depends on**: Nothing (first phase of v2.0)
**Requirements**: ERR-FOUNDATION-01, ERR-FOUNDATION-02, ERR-FOUNDATION-03, ERR-FOUNDATION-05, ERR-FOUNDATION-06, ERR-ISOLATION-01
**Success Criteria** (what must be TRUE):
  1. 每个HTTP请求响应中包含唯一的 X-Request-ID header
  2. 错误通过 fmt.Errorf %w 包装形成链，可通过 errors.Is/As 检查
  3. 外部client错误返回中文用户友好的消息（不暴露原始错误）
  4. 所有日志条目包含 request ID、caller function、文件:行号、耗时
  5. 错误码格式统一为 ERR_CATEGORY_SUBDOMAIN_CODE
  6. Panic被捕获后写结构化日志（含request ID）+ 返回中文错误JSON，不污染其他请求
**Plans**: 3 plans

Plans:
- [x] 23-01-PLAN.md — Core Infrastructure (pkg/errors package: DomainError, context, messages, recovery)
- [x] 23-02-PLAN.md — Logger Enhancement + Middleware Registration (Zap caller skip, Request ID middleware)
- [x] 23-03-PLAN.md — Controller Layer改造 (D-17: all controllers use DomainError messages)

### Phase 24: Breaking — Response Format & Frontend ErrorBoundary
**Goal**: 统一API响应格式 + 前端局部错误隔离
**Depends on**: Phase 23
**Requirements**: ERR-FOUNDATION-04, ERR-FRONTEND-01, ERR-FRONTEND-02, ERR-FRONTEND-03
**Success Criteria** (what must be TRUE):
  1. 所有API响应格式为 {code, message(中文), data, requestId}
  2. Controller层不再直接暴露 err.Error() 给客户端
  3. React组件报错时局部组件展示错误UI，不影响其他组件正常渲染
  4. API错误以Toast形式统一展示中文提示，不打断用户其他操作
  5. 前端根据error code显示对应中文提示（与后端错误字典一致）
**Plans**: 2 plans
Plans:
- [x] 24-01-PLAN.md — Backend Response Format (response.Error() with DomainError + SuccessResponseMiddleware)
- [x] 24-02-PLAN.md — Frontend ErrorBoundary + Axios Toast interceptor

### Phase 25: Service Migration — External Client Wrappers
**Goal**: 外部client错误归一化 + context超时传递
**Depends on**: Phase 24
**Requirements**: ERR-EXTERNAL-01, ERR-EXTERNAL-02, ERR-EXTERNAL-03, ERR-EXTERNAL-04, ERR-EXTERNAL-05, ERR-ISOLATION-03
**Success Criteria** (what must be TRUE):
  1. K8s client-go错误映射到DomainError（ResourceNotFound/Forbidden/Timeout等）
  2. GORM错误（RecordNotFound/UniqueViolation/ForeignKeyViolation）映射到DomainError
  3. Prometheus/SSH/Redis错误映射到DomainError + 中文消息
  4. Service层调用外部client时传递request deadline（不使用context.Background()）
  5. 所有外部client调用使用统一的错误归一化入口
**Plans**: 2 plans
Plans:
- [x] 25-01-PLAN.md — External Client Error Normalization (NormalizeK8sError, NormalizeGORMError, NormalizePrometheusError, NormalizeRedisError, NormalizeSSHError)
- [x] 25-02-PLAN.md — Service Layer Context Propagation (ctx parameter added to service methods, controllers pass gin.Context.Request.Context())

### Phase 26: Fault Isolation — Graceful Degradation
**Goal**: 局部故障隔离，外部服务不可用时提供降级体验
**Depends on**: Phase 25
**Requirements**: ERR-ISOLATION-02, ERR-ISOLATION-04
**Success Criteria** (what must be TRUE):
  1. 单一API报错不影响同菜单下其他接口正常返回
  2. 外部client超时时返回部分数据（如列表页返回已加载数据）+ 错误提示
  3. 系统整体仍可提供基础功能，故障不级联扩散
**Plans**: 2 plans
Plans:
- [x] 26-01-PLAN.md — Concurrent Fetching Infrastructure (sync.WaitGroup + partial response types)
- [x] 26-02-PLAN.md — Controller Integration + Partial Response Handling

---

## Progress

| Phase | Milestone | Plans | Status | Completed |
|-------|-----------|-------|--------|-----------|
| 01-02 | v1.0 MVP | 12/12 | Complete | 2026-04-22 |
| 03-06 | v1.1 自动化运维触发 | 10/10 | Complete | 2026-04-27 |
| 07-10 | v1.2 K8s 集群管理 | 8/8 | Complete | 2026-04-28 |
| 11-14 | v1.3 用户管理与注册审批 | 18/18 | Complete | 2026-04-29 |
| 15-18 | v1.4 用户管理 UI 改进 | 8/8 | Complete | 2026-05-07 |
| 19-22 | v1.5 Kubernetes 菜单栏全面分页 | 7/7 | Complete | 2026-05-08 |
| **23** | **v2.0 Foundation — Error Infrastructure** | **3/3** | **Complete** | **2026-05-08** |
| 24 | v2.0 Breaking — Response Format & Frontend | 2/2 | Complete    | 2026-05-09 |
| 25 | v2.0 Service Migration — External Clients | 2/2 | Complete | 2026-05-09 |
| 26 | v2.0 Fault Isolation — Graceful Degradation | 3/3 | Complete    | 2026-05-09 |

---

## v2.0 Backlog

**Phase 27+**: 待规划

---

*Last updated: 2026-05-09 — Phase 26 plans created*
