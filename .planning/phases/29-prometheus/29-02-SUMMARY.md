---
phase: "29"
plan: "02"
subsystem: prometheus-alert-rules
tags: [frontend, typescript, api-client, tanstack-query, alert-rules]
dependency_graph:
  requires:
    - alert_rule_crud_api (from 29-01)
    - promql_validation_api (from 29-01)
  provides:
    - alert_rule_typescript_client
    - alert_rule_react_hooks
  affects:
    - frontend:alert-rules-pages
tech_stack:
  added:
    - frontend/src/types/alertRule.ts
    - frontend/src/api/alertRuleApi.ts
    - frontend/src/hooks/useAlertRules.ts
  patterns:
    - TanStack Query hooks with useQuery/useMutation
    - API client pattern with axios (response.data.data)
    - Query invalidation on mutations
decisions:
  - id: D-29-02-01
    description: "TanStack Query hooks follow existing patterns from usePrometheusConfig.ts"
    rationale: "Consistency with codebase conventions"
  - id: D-29-02-02
    description: "useAlertRules uses refetchInterval: 60000 for near-realtime updates"
    rationale: "Per DASH-08 pattern from existing hooks"
metrics:
  duration: "~5 minutes"
  completed: "2026-05-12T03:10:00Z"
  tasks_completed: 3
  files_created: 3
  files_modified: 0
---

# Phase 29 Plan 02 Summary: Frontend AlertRule API Infrastructure

## One-liner

AlertRule TypeScript types, API client, and TanStack Query hooks for frontend data access layer.

## Completed Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | AlertRule TypeScript Types | 1b56f76 | frontend/src/types/alertRule.ts |
| 2 | AlertRule API Client | 3bc6617 | frontend/src/api/alertRuleApi.ts |
| 3 | TanStack Query Hooks | 674954c | frontend/src/hooks/useAlertRules.ts |

## What Was Built

### AlertRule Types (frontend/src/types/alertRule.ts)
- `AlertRule` interface with all fields: id, name, expr, forDuration, severity, labels, annotations, description, enabled, clusterId, createdBy, createdAt, updatedAt
- `CreateAlertRuleRequest` interface for rule creation
- `UpdateAlertRuleRequest` as Partial of CreateAlertRuleRequest
- `PromQLValidationResult` with valid and optional error fields
- `ListAlertRulesRequest` for pagination/filtering

### AlertRule API Client (frontend/src/api/alertRuleApi.ts)
- `list(clusterId)` - GET /alert-rules?clusterId=
- `get(id)` - GET /alert-rules/:id
- `create(data)` - POST /alert-rules
- `update(id, data)` - PUT /alert-rules/:id
- `delete(id)` - DELETE /alert-rules/:id
- `validate(query, env)` - GET /alert-rules/validate?query=&env=
- All methods return response.data.data (following apiClient pattern)

### TanStack Query Hooks (frontend/src/hooks/useAlertRules.ts)
- `useAlertRules(clusterId)` - queryKey: ['alert-rules', clusterId], refetchInterval: 60000
- `useAlertRule(id)` - queryKey: ['alert-rules', id]
- `useCreateAlertRule()` - mutationFn with query invalidation
- `useUpdateAlertRule()` - mutationFn with query invalidation
- `useDeleteAlertRule()` - mutationFn with query invalidation
- `useValidatePromQL()` - mutationFn for PromQL validation

## Deviations from Plan

None - plan executed exactly as written.

## Verification

- `npx tsc --noEmit` - PASSED (no errors)
- All 3 files created successfully
- All imports resolve correctly

## Threat Surface Scan

| Flag | File | Description |
|------|------|-------------|
| N/A | All | No new security surface - types/API/hooks only |

## Commits

- 1b56f76: feat(29-02): add AlertRule TypeScript types
- 3bc6617: feat(29-02): add AlertRule API client
- 674954c: feat(29-02): add TanStack Query hooks for AlertRule CRUD and validation

## Self-Check

All files created exist, all commits found in git log. Plan executed exactly as written.

## Status

**COMPLETE** - All 3 tasks executed and committed, SUMMARY.md created.
