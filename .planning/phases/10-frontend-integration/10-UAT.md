---
status: complete
phase: 10-frontend-integration
source: [10-01-SUMMARY.md, 10-02-SUMMARY.md, 10-03-SUMMARY.md, 10-04-SUMMARY.md]
started: 2026-04-28T02:45:00Z
updated: 2026-04-28T02:45:00Z
---

## Current Test

number: 4
name: Pod 列表页面
expected: |
  访问 /kubernetes/namespaces/:namespace/pods 显示 Pod 列表，包含状态标签（Running=绿色、Pending=黄色、Failed=红色）、分页按钮（"加载更多"），可按标签筛选搜索。
awaiting: user response

## Tests

### 1. K8s 侧边栏菜单
expected: 在主侧边栏中可见 K8s 菜单组，包含：集群总览、Workloads（HPA 子菜单）等菜单项。
result: pass

### 2. 集群选择器和命名空间选择器
expected: 在 K8s 页面顶部可见集群选择器（下拉框）和命名空间选择器，切换集群后命名空间自动重置为"全部命名空间"。
result: pass

### 3. 集群总览页面
expected: 访问 /kubernetes/overview 显示：4 个统计卡片（节点数、命名空间数、Total Pods、Pod 状态分布）、节点列表（名称、状态、角色、CPU、内存、年龄）。
result: pass

### 4. Pod 列表页面
expected: 访问 /kubernetes/namespaces/:namespace/pods 显示 Pod 列表，包含状态标签（Running=绿色、Pending=黄色、Failed=红色）、分页按钮（"加载更多"），可按标签筛选搜索。
result: pass

### 5. Deployment 列表页面
expected: 访问 /kubernetes/namespaces/:namespace/deployments 显示 Deployment 列表，包含名称、命名空间、副本数、可用副本数、状态列。
result: pass

### 6. Service 列表页面
expected: 访问 /kubernetes/namespaces/:namespace/services 显示 Service 列表，包含名称、类型标签（ClusterIP/NodePort/LoadBalancer）、格式化端口列。
result: pass

### 7. ConfigMap/Secret 列表页面
expected: 访问 /kubernetes/namespaces/:namespace/configmaps 和 /kubernetes/namespaces/:namespace/secrets 分别显示 ConfigMap 和 Secret 列表。
result: pass

### 8. Pod 详情页
expected: 点击 Pod 名称进入详情页，显示 Overview / Events / YAML 三个标签页，包含容器列表、资源使用、事件、标签注解。有一个"日志"按钮可打开 LogViewer。
result: pass

### 9. Deployment 详情页
expected: 点击 Deployment 名称进入详情页，显示 Overview / Events / YAML 三个标签页，包含副本数策略、更新策略、Pod 模板。
result: pass

### 10. HPA 列表页
expected: 访问 /kubernetes/hpa 显示 HPA 列表，包含名称、命名空间、最小/最大副本数、当前副本数、目标 CPU/内存 的状态徽章。
result: pass

### 11. HPA 详情页可编辑
expected: 点击 HPA 名称进入详情页，可以编辑 minReplicas（1-100）、maxReplicas（1-1000）、metrics（0-100）字段，保存后生效。
result: pass

### 12. LogViewer Modal
expected: 在 Pod 详情页点击"日志"按钮，弹出 LogViewer Modal，支持：容器选择下拉、时间范围选择（15m/1h/6h/24h）、实时刷新开关、日志流式显示（带时间戳）、自动滚动。
result: pass

## Summary

total: 12
passed: 12
issues: 0
pending: 0
skipped: 0

## Gaps

- truth: "在主侧边栏中可见 K8s 菜单组，包含：集群总览、Workloads（HPA 子菜单）等菜单项"
  status: resolved
  reason: "已修复：MainLayout.tsx 中 API 成功时未追加 K8s 菜单，修复后追加了 kubernetesMenu"
  severity: blocker
  test: 1
  artifacts:
    - frontend/src/layouts/MainLayout.tsx
  missing: []
