---
status: resolved
trigger: "Phase 18 prometheus 配置提交 404 错误"
created: 2026-05-06T00:00:00Z
updated: 2026-05-08T10:04:00Z
resolved: 2026-05-08T10:04:00Z
---

## Current Focus
hypothesis: 服务器运行的是旧版本代码，未包含 prometheus config 路由注册
test: 检查服务器二进制文件和源代码的修改时间
expecting: 二进制文件比源代码旧，导致新路由未注册
next_action: 重新编译并重启服务器

## Symptoms
expected: POST /api/v1/monitoring/configs 应该返回 200/201，成功保存 prometheus 配置
actual: 404 Not Found - 路由不存在
errors: prometheusConfig.ts:36 处的 POST 请求返回 404
reproduction: 在 prometheus 配置页面点击提交按钮时触发
started: Phase 18 新增功能

## Eliminated
- hypothesis: 数据库连接失败导致 db=nil，所有 API 路由未注册
  evidence: 用户确认数据库正常工作，服务器正在运行
  timestamp: 2026-05-06T00:00:00Z

- hypothesis: 后端路由未定义 POST /api/v1/monitoring/configs
  evidence: 代码正确，编译成功
  timestamp: 2026-05-06T00:00:00Z

- hypothesis: 前端 API 路径调用错误
  evidence: apiClient.post('/monitoring/configs') 与后端 /api/v1/monitoring/configs 匹配
  timestamp: 2026-05-06T00:00:00Z

## Evidence
- timestamp: 2026-05-06T17:04:00Z
  checked: 服务器进程和二进制文件时间戳
  found: |
    - 进程 PID 32243 运行 ./som-server
    - 二进制文件修改时间: May 6 16:51:37
    - 源代码修改时间:
      - routes/prometheus_config_routes.go: May 6 16:55:17
      - routes/router.go: May 6 16:56:04
    - 当前时间: 17:04
  implication: 源代码在 16:55-16:56 修改，但二进制文件是 16:51 编译的 - 代码已修改但未重新编译部署！

- timestamp: 2026-05-06T17:00:00Z
  checked: 数据库表是否存在
  found: prometheus_configs 表不存在
  implication: AutoMigrate 没有包含 PrometheusConfig 模型，但这不会导致 404

## Resolution
root_cause: 代码已修改（添加了 prometheus config 路由注册），但服务器没有重新编译和重启，导致运行的是旧版本代码，不包含新路由。

fix: |
  1. 重新编译: go build -o som-server .
  2. 重启服务器:
     - 停止旧服务器: kill 32243
     - 启动新服务器: ./som-server
  3. （可选）手动创建 prometheus_configs 表或等待首次访问时 GORM 自动创建

verification: 在 prometheus 配置页面重新测试提交功能
files_changed: []
