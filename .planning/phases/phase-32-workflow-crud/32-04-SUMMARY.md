---
phase: 32
plan: 04
subsystem: frontend
tags: [workflow, frontend, pages]
dependency-graph:
  requires: []
  provides:
    - frontend/src/pages/WorkflowList.tsx
    - frontend/src/pages/WorkflowEditor.tsx
  affects:
    - frontend/src/App.tsx
tech-stack:
  added:
    - React functional components with TypeScript
    - Ant Design components (Table, Modal, Form, Button, Tag, message)
  patterns:
    - React Router v7 for page navigation
    - TanStack Query hooks for data fetching
    - Zustand store integration for canvas state
key-files:
  created:
    - frontend/src/pages/WorkflowList.tsx
    - frontend/src/pages/WorkflowEditor.tsx
  modified:
    - frontend/src/App.tsx
decisions:
  - "使用独立页面组件 WorkflowListPage 和 WorkflowEditorPage，而非内联组件"
  - "工作流列表页使用 Modal + Form 创建新工作流"
  - "工作流编辑器通过 useLoadWorkflowToCanvas hook 加载数据到 Zustand store"
  - "保存时将 ReactFlow nodes/edges 转换为 API 格式"
metrics:
  duration: "~3 minutes"
  completed: "2026-05-13T08:40:00Z"
---

# Phase 32 Plan 04: Frontend WorkflowList and WorkflowEditor Pages

## One-liner

创建工作流列表页和工作流编辑器页面，完成 workflow 子系统的路由结构。

## Tasks Completed

| Task | Name | Status |
| ---- | ---- | ------ |
| 1 | 创建 WorkflowList.tsx | PASS |
| 2 | 创建 WorkflowEditor.tsx | PASS |
| 3 | 更新 App.tsx 路由 | PASS |

## Task Details

### Task 1: Create frontend/src/pages/WorkflowList.tsx

**Commit:** Created new file with WorkflowListPage component.

**Files created:**
- `frontend/src/pages/WorkflowList.tsx`

**Key implementation:**
- 使用 Table 展示工作流列表，包含 name、description、status、createdAt、updatedAt 字段
- status 使用 Tag 组件，颜色映射: draft=default, running=processing, completed=success, failed=error
- Modal 创建表单包含 name (必填) 和 description (可选) 字段
- 创建成功后导航到 `/workflows/${workflow.id}`

**Verification:** `grep -c "WorkflowListPage" frontend/src/pages/WorkflowList.tsx` returns `1`

### Task 2: Create frontend/src/pages/WorkflowEditor.tsx

**Commit:** Created new file with WorkflowEditorPage component.

**Files created:**
- `frontend/src/pages/WorkflowEditor.tsx`

**Key implementation:**
- 从 URL params 获取 `:id` 参数并转换为 number
- 通过 `useWorkflow(id)` 获取工作流数据
- 通过 `useLoadWorkflowToCanvas()` 加载数据到 Zustand store
- Header 包含返回按钮、标题和保存按钮
- 保存按钮将 ReactFlow nodes/edges 转换为 API 格式并调用 `saveCanvas`

**Verification:** `grep -c "WorkflowEditorPage" frontend/src/pages/WorkflowEditor.tsx` returns `1`

### Task 3: Update frontend/src/App.tsx

**Commit:** Updated App.tsx with new workflow routes.

**Files modified:**
- `frontend/src/App.tsx`

**Changes:**
- 导入 WorkflowListPage 和 WorkflowEditorPage 组件
- 删除旧路由: `<Route path="workflow" element={<WorkflowCanvas />} />`
- 添加新路由:
  - `<Route path="workflows" element={<WorkflowListPage />} />`
  - `<Route path="workflows/:id" element={<WorkflowEditorPage />} />`

**Verification:** `grep -c "WorkflowListPage|WorkflowEditorPage" frontend/src/App.tsx` returns `1`

## Deviations from Plan

None - plan executed exactly as written.

## Threat Flags

None.

## Self-Check: PASSED

- `frontend/src/pages/WorkflowList.tsx` exists
- `frontend/src/pages/WorkflowEditor.tsx` exists
- `frontend/src/App.tsx` contains WorkflowListPage and WorkflowEditorPage imports
