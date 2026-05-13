---
phase: "32"
plan: "01"
type: "execute"
wave: 1
subsystem: "backend"
tags: ["workflow", "crud", "models", "service", "controller"]
dependency_graph:
  requires: []
  provides: ["WorkflowService", "WorkflowController", "Workflow GORM models"]
  affects: ["routes"]
tech_stack:
  added: ["gorm", "gin"]
  patterns: ["MVC", "GORM soft delete", "CASCADE delete", "Transaction"]
key_files:
  created:
    - path: "models/workflow.go"
      description: "GORM models for Workflow, WorkflowNode, WorkflowEdge"
    - path: "services/workflow_service.go"
      description: "WorkflowService with CRUD operations"
    - path: "controllers/workflow_controller.go"
      description: "WorkflowController with HTTP handlers"
decisions:
  - id: "workflow-status-constants"
    decision: "Use WorkflowStatus string constants (draft/running/completed/failed)"
    rationale: "Matches existing pattern for status fields in codebase"
  - id: "unique-name-index"
    decision: "Add uniqueIndex on Workflow.Name"
    rationale: "Enforces name uniqueness at database level (WFLOW-17)"
  - id: "cascade-delete"
    decision: "Use constraint:OnDelete:CASCADE for Nodes and Edges relations"
    rationale: "Ensures cascade delete behavior (WFLOW-16)"
  - id: "nodes-edges-performance"
    decision: "List() returns workflows without nodes/edges; GetByID() uses Preload"
    rationale: "Optimizes for list view performance while enabling full canvas load"
metrics:
  duration: "3 tasks completed"
  completed: "2026-05-13"
  tasks_completed: 3
  files_created: 3
---

# Phase 32 Plan 01: Backend Models, Service, Controller

## One-liner

GORM models and CRUD service/controller for Workflow persistence with nodes and edges

## Completed Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Create Workflow GORM models | 0e04939 | models/workflow.go |
| 2 | Create WorkflowService | a48f798 | services/workflow_service.go |
| 3 | Create WorkflowController | 14e4eb0 | controllers/workflow_controller.go |

## Verification Results

**Automated checks:**
- Model patterns: 3 matches (WorkflowStatusDraft, WorkflowNode.*TableName, WorkflowEdge.*TableName)
- Service patterns: 10 matches (func.*WorkflowService, SaveNodesEdges, CheckNameAvailability)
- Controller patterns: 15 matches (func.*WorkflowController, SaveCanvas, CheckName)
- Code compiles: PASSED (go build ./...)

## Deviations from Plan

**None** - plan executed exactly as written.

## Implementation Details

### Models (models/workflow.go)

- `Workflow`: id, name (uniqueIndex), description, status, soft delete, relations with CASCADE
- `WorkflowNode`: id, workflowId, nodeType, data (JSON), positionX, positionY, orderIndex
- `WorkflowEdge`: id, workflowId, sourceNodeId, targetNodeId, edgeType, animated

### Service (services/workflow_service.go)

- `List()`: Returns all workflows ordered by updated_at DESC (without nodes/edges)
- `GetByID(uint)`: Returns workflow with Preload("Nodes") and Preload("Edges")
- `Create(*Workflow)`: Checks name uniqueness before creating
- `Update(uint, map)`: Updates workflow metadata
- `SaveNodesEdges(uint, []WorkflowNode, []WorkflowEdge)`: Transaction to replace all nodes/edges
- `Delete(uint)`: Soft delete (cascade via FK constraint)
- `CheckNameAvailability(string)`: Returns true if name is available

### Controller (controllers/workflow_controller.go)

| Endpoint | Method | Handler | Description |
| -------- | ------ | ------- | ----------- |
| /workflows | GET | List | List all workflows |
| /workflows/:id | GET | Get | Get workflow with nodes/edges |
| /workflows | POST | Create | Create new workflow |
| /workflows/:id | PUT | Update | Update workflow metadata |
| /workflows/:id | DELETE | Delete | Soft delete workflow |
| /workflows/check-name/:name | GET | CheckName | Check name availability |
| /workflows/:id/canvas | PUT | SaveCanvas | Save nodes and edges |

## Threat Flags

| Flag | File | Description |
|------|------|-------------|
| None | - | No new security surface introduced |

## Known Stubs

None.

## Self-Check: PASSED

- All files exist and compile
- All commits created with correct hashes
- Verification commands confirm patterns present
