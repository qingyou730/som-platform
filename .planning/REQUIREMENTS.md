# Requirements: SOM-Platform v2.1

**Milestone:** v2.1 K8s 详情 + 告警规则 + 执行历史 + 仪表盘增强
**Goal:** 完善 K8s 资源管理体验、增强监控告警能力、改进运维操作历史展示、统一仪表盘状态可视化
**Created:** 2026-05-09

---

## 1. K8s 详情页与操作 (K8S)

### 1.1 K8s Service 详情页

- [x] **K8S-01**: 用户可以查看 Service 详情页，包括名称、命名空间、类型、标签、选择器、端口映射、关联 Pod
- [x] **K8S-02**: 用户可以从 Service 详情页跳转至关联的 Pod 列表

### 1.2 K8s Deployment 操作

- [x] **K8S-03**: 用户可以在 Deployment 详情页对 Deployment 进行扩缩容（设置副本数）
- [x] **K8S-04**: 用户可以在 Deployment 详情页重启 Deployment（删除 Pod 触发重建）
- [x] **K8S-05**: 用户可以在 Deployment 详情页删除 Deployment（带二次确认）
- [x] **K8S-06**: K8s 写操作使用 optimistic locking（resourceVersion），遇到 409 Conflict 时自动重试

### 1.3 K8s Pod 操作

- [x] **K8S-07**: 用户可以在 Pod 详情页删除 Pod（带二次确认）

### 1.4 K8s Service 操作

- [x] **K8S-08**: 用户可以在 Service 详情页删除 Service（带二次确认）

### 1.5 K8s 操作安全

- [x] **K8S-09**: 所有删除操作要求用户在确认对话框中输入资源名称进行二次确认
- [x] **K8S-10**: 删除操作前显示操作影响的范围（如"将删除 N 个 Pod"）

---

## 2. 仪表盘增强 (DASH)

### 2.1 在线用户统计

- [x] **DASH-01**: 仪表盘显示当前在线用户数（每分钟刷新）
- [x] **DASH-02**: 在线用户追踪使用 Redis 实现，用户每次 API 请求时更新 last_seen 时间戳

### 2.2 系统状态统计

- [x] **DASH-03**: 仪表盘显示活跃角色数（当日有操作的角色数量）
- [x] **DASH-04**: 仪表盘显示监控节点数（已配置的 Prometheus targets 数量）
- [x] **DASH-05**: 仪表盘显示今日执行次数和执行成功率
- [x] **DASH-06**: 仪表盘数据使用 Redis 缓存（60s TTL），避免频繁数据库查询

### 2.3 仪表盘前端

- [x] **DASH-07**: 仪表盘所有卡片显示真实数据（替代当前硬编码的 0 值）
- [x] **DASH-08**: 仪表盘使用 TanStack Query `refetchInterval: 60000` 进行数据轮询

---

## 3. Prometheus 告警规则 (ALERT)

### 3.1 告警规则列表

- [ ] **ALERT-01**: 用户可以查看告警规则列表（名称、标签、告警条件、状态）
- [ ] **ALERT-02**: 用户可以查看单条告警规则的详细信息

### 3.2 告警规则 CRUD

- [ ] **ALERT-03**: 用户可以创建新的告警规则（名称、标签、PromQL 表达式、持续时间、严重程度）
- [ ] **ALERT-04**: 用户可以编辑已有的告警规则
- [ ] **ALERT-05**: 用户可以删除告警规则（带二次确认）
- [ ] **ALERT-06**: 创建/编辑告警规则时对 PromQL 表达式进行语法验证，验证通过后才允许保存

### 3.3 告警规则后端

- [ ] **ALERT-07**: 告警规则存储使用 MySQL 数据库（AlertRule model）
- [ ] **ALERT-08**: 告警规则变更通过 Prometheus API 同步到 Prometheus server

---

## 4. 执行历史增强 (EXEC)

### 4.1 执行历史过滤

- [ ] **EXEC-01**: 用户可以按时间范围过滤执行历史记录
- [ ] **EXEC-02**: 用户可以按执行状态（成功/失败/运行中）过滤执行历史记录
- [ ] **EXEC-03**: 用户可以按脚本名称过滤执行历史记录
- [ ] **EXEC-04**: 用户可以按主机名称过滤执行历史记录
- [ ] **EXEC-05**: 执行历史列表 API 支持多条件组合过滤

### 4.2 执行历史性能

- [ ] **EXEC-06**: 执行历史查询添加数据库索引优化（created_at, status, script_id）
- [ ] **EXEC-07**: 修复执行历史 N+1 查询问题，主机名称使用批量查询替代逐条查询

---

## Out of Scope (v2.1)

| Item | Reason |
|------|--------|
| K8s YAML 在线编辑 | K8s 有完整 kubectl apply 流程，在线编辑容易出错 |
| 执行历史重试 | 需要复杂的执行参数保存和回填，v2.x 再考虑 |
| 告警规则预览/测试 | 需要对接 Prometheus query API，复杂度高 |
| 执行历史统计摘要 | 需要后端 aggregation 查询和存储 |

---

## Traceability

| REQ-ID | Phase | Description |
|--------|-------|-------------|
| K8S-01 ~ K8S-02 | Phase 27 | K8s 详情页 |
| K8S-03 ~ K8S-10 | Phase 27 | K8s 操作 + 安全确认 |
| DASH-01 ~ DASH-08 | Phase 28 | 仪表盘增强 |
| ALERT-01 ~ ALERT-08 | Phase 29 | Prometheus 告警规则 |
| EXEC-01 ~ EXEC-07 | Phase 30 | 执行历史增强 |

---

*Requirements defined: 2026-05-09*
*Total active requirements: 33*
