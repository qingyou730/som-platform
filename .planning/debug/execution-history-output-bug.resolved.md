---
status: investigating
trigger: "多台主机执行脚本时，成功执行的服务器输出显示"无输出"；单台主机执行时正常"
created: 2026-05-12T10:30:00+08:00
updated: 2026-05-12T10:30:00+08:00
---

## Current Focus
hypothesis: "并行执行时 context 超时导致 output 为空字符串，但 UpdateHostExecutionStatus 的条件更新导致数据库未正确更新"
test: "分析 ssh_executor.go 中 context 超时时的 output 返回行为"
expecting: "如果 context 超时，output 可能为空字符串或部分数据，导致条件更新被跳过"
next_action: "检查是否有其他原因导致 output 为空，添加后端日志验证"

## Symptoms
expected: "多台主机执行脚本时，成功执行的服务器应显示实际输出"
actual: "多台主机执行时，成功执行的服务器输出显示"无输出""
errors: []
reproduction: "1. 选择多台主机执行脚本 2. 执行完成 3. 查看详情 4. 成功执行的主机显示无输出"
started: "多主机执行场景"

## Eliminated

## Evidence

- timestamp: 2026-05-12T10:35:00+08:00
  checked: "execution_controller.go GetExecution 方法"
  found: "API 返回结构: {execution, hostExecutions[]}，hostExecutions 数组按 host_id ASC 排序"
  implication: "数据返回结构正确，问题可能在数据库查询或存储层"

- timestamp: 2026-05-12T10:40:00+08:00
  checked: "execution_worker.go executeParallel 方法"
  found: "executeHostParallel 通过 goroutine 并发执行，使用 WaitGroup 等待完成"
  implication: "存在并发执行场景，需检查数据库更新是否存在竞态"

- timestamp: 2026-05-12T10:45:00+08:00
  checked: "execution_worker.go UpdateHostExecutionStatus 调用"
  found: "output 只在非空字符串时才会被添加到更新映射"
  implication: "如果 output=''，数据库不会被更新，可能保留旧值"

- timestamp: 2026-05-12T10:50:00+08:00
  checked: "ssh_executor.go ExecuteScript 方法"
  found: "使用 session.Run 执行命令，output 通过 buffer 捕获"
  implication: "如果 context 超时被取消，session.Close() 后 buffer 可能只有部分数据"

- timestamp: 2026-05-12T10:55:00+08:00
  checked: "OutputViewer.tsx 和 ExecutionDetailPage.tsx"
  found: "前端通过 hostId 匹配 WebSocket 消息更新 hostExecutions"
  implication: "初始化数据来自 API 响应，WebSocket 只做增量更新"

## Resolution
root_cause: "疑似并发执行时 context 超时导致 output 不完整"
fix: "需要进一步验证：1. 检查数据库中 output 实际值 2. 添加后端日志 3. 考虑增加 context 超时时间"
verification: "待验证"
files_changed: []
