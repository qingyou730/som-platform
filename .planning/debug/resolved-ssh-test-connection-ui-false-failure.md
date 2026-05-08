---
status: resolved
trigger: "ssh-test-connection-ui-false-failure"
created: 2026-05-07T00:00:00+08:00
updated: 2026-05-07T00:00:00+08:00
---

## Current Focus

hypothesis: 前端API响应处理中字段名大小写不匹配
test: 检查operations.ts中testConnection函数如何处理API响应
expecting: 返回的data.Success应映射到success，data.Error映射到error
next_action: 已修复，等待人工验证

## Symptoms

expected: 测试连接成功时UI应显示绿色勾或成功状态
actual: API返回{"code":0,"data":{"HostID":2,"Success":true,"Error":""},"message":"success"}，但UI显示红叉标红
errors: 无后端错误，API返回成功
reproduction: 在主机列表页点击测试连接按钮
started: 未知

## Eliminated

- hypothesis: 后端API返回错误
  evidence: 后端日志显示请求成功，返回HTTP 200和正确的JSON结构
  timestamp: 2026-05-07

## Evidence

- timestamp: 2026-05-07
  checked: "services/host_svc.go"
  found: "SSHTestResult struct使用大写字段名 Success bool, Error string"
  implication: "后端返回的JSON字段是大写的Success和Error"

- timestamp: 2026-05-07
  checked: "frontend/src/api/operations.ts"
  found: "testConnection函数直接返回response.data.data，未进行字段名转换"
  implication: "前端收到大写字段但期望小写字段，导致result.success为undefined"

## Resolution

root_cause: "前端operations.ts中testConnection函数直接返回后端响应数据，但后端SSHTestResult使用大写字段名(Success/Error)，前端期望小写(success/error)。当访问result.success时得到undefined，被判为falsy值导致UI显示失败。"

fix: "在operations.ts的testConnection函数中添加字段映射：return { success: data.Success, error: data.Error }"

verification: "已修复代码，需在UI测试验证"

files_changed:
  - "frontend/src/api/operations.ts"
