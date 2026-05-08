---
slug: cluster-overview-roles-memory-age
title: "集群总览: 角色为空、内存单位、年龄格式"
status: in_progress
created: 2026-05-08
symptoms:
  - "角色栏为空"
  - "内存显示为 Ki 格式（如 128974848Ki）而非 GB"
  - "年龄显示为相对时间（如 30d）而非具体时间"
rootCauses:
  - "后端 ListNodes 只检查 node-role.kubernetes.io/master 和 node-role.kubernetes.io/worker 标签"
  - "内存使用 resourceQuantity.String() 直接输出 Ki 格式"
  - "年龄使用 formatAge() 返回相对时间"
fixes:
  - "扩展角色检测逻辑，支持更多 Kubernetes 标签约定"
  - "内存转换为 GB 格式（除以 1024*1024*1024）"
  - "年龄改为显示 CreationTimestamp 具体时间"
files:
  - services/workload_service.go:89-133 (ListNodes 函数)
  - services/workload_service.go:660-673 (formatAge 函数)
---
