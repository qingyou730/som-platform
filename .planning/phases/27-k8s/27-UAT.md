---
status: complete
phase: 27-k8s
source:
  - 27-01-SUMMARY.md
  - 27-02-SUMMARY.md
  - 27-03-SUMMARY.md
  - 27-04-SUMMARY.md
started: 2026-05-11T05:51:00Z
updated: 2026-05-11T06:09:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Navigate to Service Detail Page
expected: From K8s Service list, clicking a Service row navigates to ServiceDetailPage
result: issue
reported: "ServiceListPage 没有实现行点击导航功能。点击 Service 名称单元格无法触发导航。但直接访问 ServiceDetailPage URL 可以正常加载。"
severity: major

### 2. Service Overview Tab
expected: Overview tab shows: basic info (name, namespace, type, cluster-IP), labels, selector, port mappings
result: pass

### 3. Service Related Pods Table
expected: Related Pods table is filtered by service.labelSelector. Clicking a Pod row navigates to PodDetailPage.
result: pass

### 4. Service YAML Tab
expected: YAML tab displays the full Service YAML. Copy button copies YAML to clipboard.
result: pass

### 5. Deployment Scale Operation
expected: Clicking scale button opens Popover with InputNumber. Setting replicas and confirming triggers PATCH and shows success message.
result: pass

### 6. Deployment Restart Operation
expected: Clicking restart button opens Popover with two options (Rolling Restart / Fast Restart).
result: pass

### 7. Deployment Delete with Confirmation
expected: Clicking delete button opens DeleteConfirmModal. Shows affected Pod count. Typing the exact Deployment name and confirming triggers DELETE.
result: pass

### 8. Pod Delete with Confirmation
expected: From PodDetailPage, clicking delete opens DeleteConfirmModal. Shows affectedCount=1.
result: skipped
reason: 未找到可测试的 Pod 资源（测试环境中无可用 Pod）

### 9. Service Delete with Confirmation
expected: From ServiceDetailPage, clicking delete opens DeleteConfirmModal. Shows affectedCount=0.
result: skipped
reason: ServiceDetailPage 删 除按钮已存在，但后端返回 500 错误（getService API 问题），无法完整测试

## Summary

total: 9
passed: 6
issues: 1
pending: 0
skipped: 2
blocked: 0

## Gaps

- truth: "从 Service 列表点击一行 Service 跳转到 ServiceDetailPage"
  status: failed
  reason: "User reported: ServiceListPage 没有实现行点击导航功能，点击 Service 名称无法触发导航"
  severity: major
  test: 1
  root_cause: "ServiceListPage.tsx 没有 onRow 或 onClick 处理器来处理行点击事件进行导航"
  artifacts:
    - path: "frontend/src/pages/Kubernetes/ServiceListPage.tsx"
      issue: "缺少行点击导航逻辑"
  missing:
    - "添加 onRow 点击处理：navigate(`/kubernetes/workloads/namespaces/${record.namespace}/services/${record.name}`)"
