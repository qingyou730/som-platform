# Phase 7: Data Models + Kubeconfig Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-27
**Phase:** 07-data-models-kubeconfig-foundation
**Areas discussed:** Kubeconfig解析与存储, 多集群Clientset管理, 集群选择器设计, 连通性测试策略

---

## Kubeconfig解析与存储

| Option | Description | Selected |
|--------|-------------|----------|
| 整体加密存储 | kubeconfig 整体 AES-256-GCM 加密存储，用 client-go 直接加载 | |
| 解析后结构化存储 | 解析 kubeconfig，提取 cluster/user/context 字段存入 DB | ✓ |

**User's choice:** 解析后结构化存储
**Notes:** kubeconfig 中所有 context 都导入为独立集群记录

---

## 多Context处理

| Option | Description | Selected |
|--------|-------------|----------|
| 用户选择 context 上传 | 上传后让用户选择使用哪个 context | |
| 导入所有 context | 把 kubeconfig 中所有 context 都导入为独立集群记录 | ✓ |

**User's choice:** 导入所有 context

---

## 多集群Clientset管理

| Option | Description | Selected |
|--------|-------------|----------|
| ClusterRegistry 模式 | 使用 client-go 的 ClusterRegistry 机制注册多个集群 | ✓ |
| 动态创建 + 缓存 | 每次操作时从 DB 解密 kubeconfig 创建 config | |
| 全局 Map 预加载 | 应用启动时加载所有集群 config 到内存 Map | |

**User's choice:** ClusterRegistry 模式

---

## 集群选择器设计

| Option | Description | Selected |
|--------|-------------|----------|
| 全局 Zustand store | Zustand store 存储当前选中集群 ID，所有 K8s 页面共享 | |
| URL 参数 | 集群 ID 放在 URL 路径中 | |
| 本地状态 | 每个页面自己维护当前集群选择，无全局同步 | ✓ |

**User's choice:** 本地状态

---

## 选择器形式

| Option | Description | Selected |
|--------|-------------|----------|
| 页面顶部下拉选择器 | 在 K8s 相关页面顶部放置集群下拉选择器 | ✓ |
| 侧边栏集群切换 | 在侧边栏的 K8s 菜单下显示集群列表 | |

**User's choice:** 页面顶部下拉选择器

---

## 连通性测试时机

| Option | Description | Selected |
|--------|-------------|----------|
| 添加时测试 | 上传 kubeconfig 时立即测试 API Server 连通性 | ✓ |
| 手动触发测试 | 添加时不做测试，提供独立的'测试连接'按钮 | |
| 定时探测 | 后台定期探测集群连通性，页面显示集群健康状态 | |

**User's choice:** 添加时测试

---

## 失败处理

| Option | Description | Selected |
|--------|-------------|----------|
| 允许保存（离线状态） | 测试失败仍保存集群，但标记为离线状态 | ✓ |
| 不允许保存 | 测试必须成功才能保存集群记录 | |

**User's choice:** 允许保存（离线状态）

---

## Claude's Discretion

- 数据库表的具体索引设计
- API 路由结构（CRUD endpoints）
- 测试超时时间和重试策略
- 离线状态的前端展示样式

## Deferred Ideas

None — discussion stayed within phase scope.
