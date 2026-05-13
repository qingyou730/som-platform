---
phase: "29"
plan: "03"
subsystem: prometheus-alert-rules
tags: [frontend, react, typescript, ant-design, alert-rules, promql]
dependency_graph:
  requires:
    - alert_rule_typescript_client (from 29-02)
    - alert_rule_react_hooks (from 29-02)
  provides:
    - alert_rule_list_ui
    - alert_rule_detail_drawer
    - alert_rule_form_ui
    - alert_rule_page_routing
  affects:
    - frontend:alert-rules-pages
tech_stack:
  added:
    - frontend/src/pages/AlertRules/ (4 components)
  patterns:
    - Ant Design Table with row click for drawer
    - Debounced input validation (500ms)
    - Form validation with status display
    - URL-based routing for list/create/edit modes
    - TanStack Query hooks integration
decisions:
  - id: D-29-03-01
    description: "AlertRuleDetail as separate component from AlertRuleList"
    rationale: "Separation of concerns - detail display is independent from list logic"
  - id: D-29-03-02
    description: "Single AlertRulesPage handles list/create/edit via URL detection"
    rationale: "Avoids creating separate pages for create and edit modes"
  - id: D-29-03-03
    description: "PromQL validation debounce at 500ms"
    rationale: "Per UI-SPEC requirement, balances responsiveness with API call efficiency"
metrics:
  duration: "~8 minutes"
  completed: "2026-05-12T02:59:00Z"
  tasks_completed: 4
  files_created: 4
  files_modified: 1
---

# Phase 29 Plan 03 Summary: Frontend AlertRule UI Components

## One-liner

AlertRule list page with Table/Drawer, create/edit form with PromQL validation, and React Router routing.

## Completed Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | AlertRuleList Component | afd1445 | frontend/src/pages/AlertRules/AlertRuleList.tsx |
| 2 | AlertRuleDetail Drawer | 09e98fa | frontend/src/pages/AlertRules/AlertRuleDetail.tsx |
| 3 | AlertRuleForm | 6bafae6 | frontend/src/pages/AlertRules/AlertRuleForm.tsx |
| 4 | AlertRules Page + Routing | 211c9bf | frontend/src/pages/AlertRules/index.tsx, frontend/src/App.tsx |

## What Was Built

### AlertRuleList (frontend/src/pages/AlertRules/AlertRuleList.tsx)
- Table with columns: name, severity (Tag), status (Tag), expr snippet (50 char truncation), action buttons
- Row click opens AlertRuleDetail drawer
- Delete button triggers DeleteConfirmModal with name input confirmation
- Uses useAlertRules(clusterId) and useDeleteAlertRule() hooks
- Severity colors: critical=red, warning=orange, info=blue
- Status colors: enabled=green, disabled=default

### AlertRuleDetail (frontend/src/pages/AlertRules/AlertRuleDetail.tsx)
- Drawer width 400px (per UI-SPEC)
- Displays: name, severity Tag, status Tag, PromQL expr (with copy button), forDuration, labels as Key=Value Tags, description, createdAt/updatedAt
- Edit button triggers onEdit callback

### AlertRuleForm (frontend/src/pages/AlertRules/AlertRuleForm.tsx)
- Form fields: name (Input), severity (Select: critical/warning/info), labels (Input), expr (TextArea), forDuration (Select: 0/1m/5m/10m/30m/1h), description (TextArea)
- Debounced PromQL validation (500ms) via useValidatePromQL hook
- Validation status display: idle/validating/valid/invalid/unreachable
- When Prometheus unreachable: warning message + "仍要保存" acknowledgment button
- Manual "验证 PromQL" button
- Save disabled when validation fails (unless user acknowledged unreachable warning)
- Handles both create and edit modes via initialValues prop

### AlertRulesPage (frontend/src/pages/AlertRules/index.tsx)
- Three modes detected via URL: list (/monitoring/alert-rules), create (/alerts/new), edit (/alerts/:id/edit)
- List mode: header "告警规则" + "创建告警规则" button, cluster selector, AlertRuleList
- Create/Edit mode: back button, title, AlertRuleForm
- Cluster selector loads from clusterApi.list(), defaults to first online cluster
- Routes registered in App.tsx for all three URL patterns

## Deviations from Plan

None - plan executed exactly as written.

## Verification

- `npx tsc --noEmit` - PASSED (no errors)
- All 4 components created and imported correctly
- TypeScript compilation successful
- Routing configured in App.tsx

## Threat Surface Scan

| Flag | File | Description |
|------|------|-------------|
| N/A | All | No new security surface - UI components only, all data from existing API hooks |

## Commits

- afd1445: feat(29-03): add AlertRuleList component with Table and detail drawer
- 09e98fa: feat(29-03): add AlertRuleDetail drawer component
- 6bafae6: feat(29-03): add AlertRuleForm component with PromQL validation
- 211c9bf: feat(29-03): add AlertRules page with routing for list/create/edit

## Self-Check

- [x] All 4 files created exist
- [x] All 4 commits found in git log
- [x] TypeScript compilation passes
- [x] Plan executed exactly as written

## Status

**COMPLETE** - All 4 tasks executed and committed, SUMMARY.md created.
