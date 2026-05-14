---
phase: "32"
plan: "03"
type: "execute"
wave: 2
subsystem: "frontend"
tags: ["workflow", "api-client", "tanstack-query", "zustand"]
dependency_graph:
  requires:
    - "32-02"
  provides:
    - "frontend/src/api/workflow.ts"
    - "frontend/src/hooks/useWorkflows.ts"
    - "frontend/src/stores/workflowStore.ts"
    - "frontend/src/types/workflow.ts"
  affects:
    - "frontend/src/pages/WorkflowCanvas"
    - "frontend/src/pages/WorkflowList"
tech_stack:
  added:
    - "@tanstack/react-query (existing)"
    - "zustand (existing)"
  patterns:
    - "TanStack Query hooks for API data fetching"
    - "Zustand store for canvas state management"
    - "API converter functions for format transformation"
key_files:
  created:
    - "frontend/src/api/workflow.ts"
    - "frontend/src/hooks/useWorkflows.ts"
  modified:
    - "frontend/src/stores/workflowStore.ts"
    - "frontend/src/types/workflow.ts"
decisions:
  - "JSON.stringify/parse for node data field (GORM JSON column)"
  - "String conversion for IDs (ReactFlow uses strings, API uses uints)"
  - "workflowToApi/apiToWorkflow for format conversion"
  - "useLoadWorkflowToCanvas syncs API format to ReactFlow format"
---

# Phase 32 Plan 03 Summary: Frontend API Client, Hooks, Store Update

## One-liner

Frontend workflow API layer with TanStack Query hooks and Zustand store integration for CRUD operations and canvas sync.

## Completed Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create workflow API client | d6a2d0f | frontend/src/api/workflow.ts |
| 2 | Update workflow types | d6a2d0f | frontend/src/types/workflow.ts |
| 3 | Create workflow TanStack Query hooks | d6a2d0f | frontend/src/hooks/useWorkflows.ts |
| 4 | Update workflowStore with loadWorkflow/clearCanvas | d6a2d0f | frontend/src/stores/workflowStore.ts |

## What Was Built

### API Client (frontend/src/api/workflow.ts)
- `workflowApi.list()` - List all workflows
- `workflowApi.get(id)` - Get single workflow with nodes/edges
- `workflowApi.create(data)` - Create new workflow
- `workflowApi.update(id, data)` - Update workflow metadata
- `workflowApi.delete(id)` - Delete workflow
- `workflowApi.checkName(name)` - Check name availability
- `workflowApi.saveCanvas(id, nodes, edges)` - Save canvas state
- `workflowToApi()` - Convert ReactFlow format to API format
- `apiToWorkflow()` - Convert API response to ReactFlow format

### TypeScript Types (frontend/src/types/workflow.ts)
- `WorkflowStatus` - 'draft' | 'running' | 'completed' | 'failed'
- `WorkflowNode` - API format for workflow nodes
- `WorkflowEdge` - API format for workflow edges
- `Workflow` - Full workflow with nodes and edges
- `WorkflowListItem` - Workflow list item (without nodes/edges)
- `CreateWorkflowRequest` - Create workflow request body
- `UpdateWorkflowRequest` - Update workflow request body

### TanStack Query Hooks (frontend/src/hooks/useWorkflows.ts)
- `useWorkflows()` - List all workflows with caching
- `useWorkflow(id)` - Get single workflow
- `useCreateWorkflow()` - Create workflow mutation
- `useUpdateWorkflow()` - Update workflow mutation
- `useDeleteWorkflow()` - Delete workflow mutation
- `useCheckWorkflowName()` - Check name availability mutation
- `useSaveWorkflowCanvas()` - Save canvas mutation
- `useLoadWorkflowToCanvas()` - Sync API data to ReactFlow store

### Zustand Store Updates (frontend/src/stores/workflowStore.ts)
- `workflowId: number | null` - Currently loaded workflow ID
- `setWorkflowId(id)` - Set current workflow ID
- `loadWorkflow(nodes, edges, workflowId)` - Load workflow into canvas
- `clearCanvas()` - Clear canvas and reset state

## Verification Results

| Check | Result |
|-------|--------|
| workflowApi functions (7) | PASS |
| TypeScript compilation | PASS |
| Workflow types (4) | PASS |
| TanStack Query hooks (8) | PASS |
| workflowStore functions (4) | PASS |

## Deviations from Plan

None - plan executed exactly as written.

## Metrics

- **Duration**: ~5 minutes
- **Completed**: 2026-05-13T09:36:00Z
- **Tasks completed**: 4/4
- **Files created**: 2
- **Files modified**: 2

## Self-Check: PASSED

- frontend/src/api/workflow.ts: FOUND
- frontend/src/hooks/useWorkflows.ts: FOUND
- frontend/src/stores/workflowStore.ts: FOUND
- frontend/src/types/workflow.ts: FOUND
- Commit d6a2d0f: FOUND
