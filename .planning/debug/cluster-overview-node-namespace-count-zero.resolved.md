---
status: resolved
trigger: "cluster-overview-node-namespace-count-zero"
created: 2026-05-07T00:00:00Z
updated: 2026-05-07T09:26:00Z
resolved_at: 2026-05-07T09:35:00Z
human_confirmed: true
---

## Current Focus
root_cause: "GetClusterOverview uses Limit: 1 in ListOptions, then counts len(nodes.Items) which returns only 1 (or 0 if empty)"

## Symptoms
expected: 节点数和namespace数量应该显示K8s集群中的实际节点数量和namespace数量
actual: 节点数和namespace显示为0或1（异常偏少）
reproduction: 打开集群总览页面即可看到问题
started: 功能上线以来一直存在

## Eliminated

## Evidence
- timestamp: 2026-05-07
  checked: "services/workload_service.go GetClusterOverview函数"
  found: "第46行和第53行使用了 metav1.ListOptions{Limit: 1}，然后用 len(nodes.Items) 计算数量"
  implication: "Limit: 1 导致API只返回1个item，len()永远返回1或0"

- timestamp: 2026-05-07
  checked: "代码修改与服务进程状态对比"
  found: "workload_service.go 修改时间: 5月7日 16:22, som-server二进制创建时间: 5月6日 17:54, 旧进程启动时间: 5月7日 17:54"
  implication: "服务运行的是旧代码！源代码修改后没有重新编译部署"

- timestamp: 2026-05-07
  checked: "重新编译并重启服务"
  found: "执行 go build -o som-server . 成功，kill旧进程(87216)，启动新进程(50251)"
  implication: "新代码已部署到运行中的服务"

## Resolution
root_cause: "GetClusterOverview函数中ListOptions设置了Limit: 1，但代码使用len(nodes.Items)作为总数，导致节点数和namespace数总是0或1。修复代码后未重新编译部署服务。"
fix: "1. 移除了Limit: 1，使用空的ListOptions{}以获取完整的节点和namespace列表 2. 重新编译并重启服务"
verification: "服务已重启 (PID 50251)，等待用户在浏览器中验证节点数是否正确显示"
files_changed:
  - services/workload_service.go
