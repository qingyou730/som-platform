---
status: investigating
trigger: "Bug 1 (P2): 保存按钮返回 409 Conflict; Bug 6 (P2): 疑似保存操作错写其他工作流数据"
created: 2026-05-19T00:00:00Z
updated: 2026-05-19T00:00:00Z
---

## Current Focus
hypothesis: "创建工作流后返回的 workflow.id 可能是错误的（可能是 1 而不是新创建的 ID），导致编辑了 ID=1 的工作流，保存时名称冲突返回 409"
test: "检查前端创建工作流后的导航逻辑和 API 响应处理"
expecting: "确认 result.id 是否正确传递"
next_action: "整理分析结论，准备输出根因报告"

## Symptoms
expected: "Bug 1: 保存成功(200 OK)或明确错误提示; Bug 6: 不应更新 ID=1 的工作流"
actual: "Bug 1: API 返回 409 Conflict (空 body); Bug 6: ID=1 工作流被错误更新"
errors: ["HTTP 409 Conflict"]
reproduction: "1. 点击创建工作流 2. 填写名称后创建 3. 自动跳转到编辑器页面 4. 点击保存按钮"
started: "未知"

## Eliminated
<!-- 空 -->

## Evidence
- timestamp: 2026-05-19
  checked: "前端 WorkflowList.tsx handleCreate 函数"
  found: "创建成功后导航到 `/workflows/${result.id}`"
  implication: "如果 result.id 是 1，将导航到 ID=1 的工作流编辑器"

- timestamp: 2026-05-19
  checked: "前端 useCreateWorkflow hook"
  found: "mutation 返回 workflowApi.create 的结果，即 response.data.data"
  implication: "result 是 Workflow 对象，包含 id 字段"

- timestamp: 2026-05-19
  checked: "后端 workflow_controller.go Update 方法"
  found: "当 req.Name 不为空且 CheckNameAvailability 返回 false 时，返回 409 Conflict"
  implication: "409 错误来自名称冲突检查"

- timestamp: 2026-05-19
  checked: "后端 workflow_controller.go SaveCanvas 方法"
  found: "SaveCanvas 方法不进行名称检查，不会返回 409"
  implication: "409 错误一定来自 Update 方法"

- timestamp: 2026-05-19
  checked: "前端 WorkflowEditor.tsx handleSave 函数"
  found: "调用 useSaveWorkflowCanvas，发送 { id, nodes, edges } 到 PUT /api/v1/workflows/{id}/canvas"
  implication: "保存按钮调用 SaveCanvas，不是 Update"

- timestamp: 2026-05-19
  checked: "路由定义 workflow_routes.go"
  found: "PUT /:id/canvas 在 PUT /:id 之后定义，但更具体的路由应该优先匹配"
  implication: "Gin 路由顺序可能不是问题"

- timestamp: 2026-05-19
  checked: "后端 Create 方法"
  found: "Create 返回 workflow 对象，GORM Create 后 workflow.ID 应该被填充"
  implication: "如果创建成功，返回的 workflow 应该包含正确的 ID"

## Resolution
root_cause: ""
fix: ""
verification: ""
files_changed: []
