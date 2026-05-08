---
slug: cluster-overview-roles-memory-age
title: "集群总览: 角色为空、内存单位、年龄格式"
status: resolved
created: 2026-05-08
updated: 2026-05-08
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
  - "内存转换为 GiB/MiB 格式"
  - "年龄改为显示 CreationTimestamp 具体时间 (YYYY-MM-DD HH:MM)"
files:
  - services/workload_service.go (ListNodes 函数, formatMemory 函数)
verification:
  - "角色检测支持 node-role.kubernetes.io/master, node.kubernetes.io/role, node-role 三种标签"
  - "内存显示格式：120 GiB / 512 MiB"
  - "年龄显示格式：2026-01-15 10:30"
---

## Root Cause Analysis

### 1. 角色为空
**原因**: ListNodes 只检查标准的 `node-role.kubernetes.io/master` 和 `node-role.kubernetes.io/worker` 标签，但很多集群使用其他标签约定如 `node.kubernetes.io/role` 或 `node-role`。

**修复**: 扩展角色检测逻辑，同时检查三种标签约定：
- `node-role.kubernetes.io/master|worker`
- `node.kubernetes.io/role: master|control-plane|worker|compute`
- `node-role: master|control-plane|worker|compute`

### 2. 内存显示 Ki 格式
**原因**: 使用 `resourceQuantity.String()` 直接输出 Kubernetes 的 Ki 格式字符串。

**修复**: 添加 `formatMemory` 函数，将字节数转换为人类可读的 GiB/MiB 格式：
```go
func formatMemory(qty resource.Quantity) string {
    bytes := qty.Value()
    giB := bytes / (1024 * 1024 * 1024)
    miB := bytes / (1024 * 1024)
    if giB > 0 {
        return fmt.Sprintf("%d GiB", giB)
    }
    return fmt.Sprintf("%d MiB", miB)
}
```

### 3. 年龄显示相对时间
**原因**: `formatAge()` 函数返回 `30d` 这样的相对时间格式。

**修复**: 改用 `CreationTimestamp.Time.Format("2006-01-02 15:04")` 显示绝对时间。

## Files Changed

- `services/workload_service.go`:
  - 添加 `import "k8s.io/apimachinery/pkg/api/resource"`
  - ListNodes 函数：Memory 和 Age 字段格式化
  - 新增 `formatMemory` 函数
