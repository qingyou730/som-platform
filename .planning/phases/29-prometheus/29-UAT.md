---
status: complete
phase: 29-prometheus
source: 29-01-SUMMARY.md, 29-02-SUMMARY.md, 29-03-SUMMARY.md, 29-04-SUMMARY.md
started: 2026-05-12T06:15:00Z
updated: 2026-05-12T14:51:00Z
---

## Current Test

[testing complete]

## Tests

### 1. View AlertRule List
expected: Navigate to /monitoring/alert-rules. Table displays with columns: name, severity (colored Tag), status (colored Tag), expr snippet (~50 chars), action buttons. Rules are loaded from API.
result: pass

### 2. Open AlertRule Detail Drawer
expected: Click any row in the table. A drawer (400px wide) opens showing: name, severity Tag, status Tag, PromQL expression (with copy button), forDuration, labels as Key=Value Tags, description, createdAt/updatedAt. Click outside or X to close.
result: pass

### 3. Create AlertRule
expected: Click "创建告警规则" button. Navigate to /alerts/new?clusterId=X. Fill form: name, severity (Select), labels, expr (PromQL), forDuration, description. Click "验证 PromQL" shows validation status. Click 保存, navigate to /monitoring/alerts after success.
result: pass

### 4. Edit AlertRule
expected: Click Edit button on a rule row. Navigate to /alerts/:id/edit with form pre-filled. Modify fields, save, navigate to /monitoring/alerts after success.
result: pass

### 5. Delete AlertRule
expected: Click Delete button on a rule row. A confirmation modal appears with name input. Type the rule name, click confirm. Rule is removed from list.
result: pass

### 6. PromQL Validation - Valid
expected: Enter a valid PromQL expression (e.g., `up == 0`). After 500ms debounce, validation status shows "valid" (green). Save button is enabled.
result: pass

### 7. PromQL Validation - Invalid
expected: Enter an invalid PromQL expression (e.g., `up ==`). Validation status shows "invalid" with error message. Save button is disabled.
result: skipped
reason: "Skipped - user declined to test invalid PromQL"

### 8. Prometheus Unreachable Warning
expected: With Prometheus unavailable, enter valid PromQL. After debounce, status shows "unreachable" with warning message. A "仍要保存" (save anyway) button appears. Clicking it enables Save.
result: skipped
reason: "Skipped - requires Prometheus to be unreachable"

## Summary

total: 8
passed: 6
issues: 0
pending: 0
skipped: 2
blocked: 0

## Gaps

[none]

## Issues Fixed During UAT

- Menu item missing: Added `/monitoring/alert-rules` to casbin_service.go hardcoded policies
- Menu item parent_id wrong: Fixed alert_rules menu to have correct parent_id=39 (监控中心)
- alert_rules table missing: Created migration 006_alert_rules.up.sql
- clusterId missing in create payload: Added clusterId to form submit payload
- Ant Design Alert deprecated `message` prop: Changed to `title`
