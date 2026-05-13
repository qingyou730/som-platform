---
phase: "29"
plan: "04-gaps"
type: fix
depends_on: ["29-04"]
gaps_mode: true
files_modified:
  - controllers/alert_rule_controller.go
  - frontend/src/types/alertRule.ts
  - frontend/src/pages/AlertRules/AlertRuleForm.tsx
  - frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx
  - frontend/src/pages/AlertRules/AlertRuleEditPage.tsx
autonomous: true
requirements:
  - ALERT-03
  - ALERT-04
  - ALERT-08
---

# Phase 29 Gap Fix Plan

## Gap Summary

| Gap | Severity | Status |
|-----|----------|--------|
| BLOCKER 1: Missing `env` field in Create/Update frontend payload | BLOCKER | To Fix |
| BLOCKER 2: Delete passes empty `env` to SyncToConfigMap/TriggerPrometheusReload | BLOCKER | To Fix |
| WARNING 1: Navigation goes to `/monitoring/alerts` instead of `/monitoring/alert-rules` | WARNING | To Fix |

---

## BLOCKER 1: Missing `env` Field in Create/Update Operations

### Root Cause Analysis

- Backend `CreateAlertRuleRequest.Env` has `binding:"required"` at `controllers/alert_rule_controller.go:88`
- Backend `UpdateAlertRuleRequest.Env` has `binding:"required"` at `controllers/alert_rule_controller.go:149`
- Frontend `CreateAlertRuleRequest` type does NOT include `env` field (`frontend/src/types/alertRule.ts:19-29`)
- `AlertRuleForm.tsx` does NOT include `env` in form or payload

### Fix Strategy

**Decision**: Keep `env` required on backend (needed for `ValidatePromQL` to route to correct Prometheus). Add `env` to frontend.

**Changes Required**:

1. **`frontend/src/types/alertRule.ts`**: Add `env: string` to `CreateAlertRuleRequest` interface
2. **`frontend/src/pages/AlertRules/AlertRuleForm.tsx`**: Add hidden `env` field with value `"production"` (default)
3. **`frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx`**: Pass `env="production"` to form
4. **`frontend/src/pages/AlertRules/AlertRuleEditPage.tsx`**: Pass `env="production"` from existing rule data (if stored) or use "production"

### Verification

```bash
# Check env field added to type
grep -c '"env"' frontend/src/types/alertRule.ts

# Check env in form payload
grep -c 'env:' frontend/src/pages/AlertRules/AlertRuleForm.tsx
```

---

## BLOCKER 2: Delete Uses Empty Env String

### Root Cause Analysis

`services/alert_rule_service.go:153,161`:
```go
s.SyncToConfigMap(rule.ClusterID, "")   // Empty env
s.TriggerPrometheusReload(rule.ClusterID, "")  // Empty env
```

**Impact**: These methods receive `env` but DO NOT use it internally. Passing empty string is functionally harmless but indicates design inconsistency.

### Fix Strategy

**Decision**: Pass `"default"` as env value for consistency, since the service methods accept but ignore the parameter.

**Change Required**:

1. **`services/alert_rule_service.go`**: Change `""` to `"default"` in Delete method lines 153 and 161

### Alternative Considered

Could refactor `SyncToConfigMap` and `TriggerPrometheusReload` to remove unused `env` parameter, but this would require changing method signatures across multiple call sites. Deferred to future cleanup.

### Verification

```bash
# Check Delete uses proper env value
grep -A2 'func.*Delete' services/alert_rule_service.go | grep -c '"default"'
```

---

## WARNING 1: Wrong Navigation Path After Save

### Root Cause

`AlertRuleCreatePage` and `AlertRuleEditPage` both navigate to `/monitoring/alerts` on success:
- `/monitoring/alerts` → `AlertListPage` (Prometheus firing alerts)
- `/monitoring/alert-rules` → `AlertRulesPage` (Alert rules list)

### Fix Strategy

Change `onSuccess` navigation from `/monitoring/alerts` to `/monitoring/alert-rules`.

**Changes Required**:

1. **`frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx`**: Change `navigate('/monitoring/alerts')` to `navigate('/monitoring/alert-rules')`
2. **`frontend/src/pages/AlertRules/AlertRuleEditPage.tsx`**: Same change

### Verification

```bash
# Check correct navigation path
grep -c '/monitoring/alert-rules' frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx
grep -c '/monitoring/alert-rules' frontend/src/pages/AlertRules/AlertRuleEditPage.tsx
```

---

## Task Breakdown

<task type="fix">
<name>Fix BLOCKER 1: Add env to frontend types and form</name>
<files>
  - frontend/src/types/alertRule.ts
  - frontend/src/pages/AlertRules/AlertRuleForm.tsx
</files>
<action>
1. Edit `frontend/src/types/alertRule.ts`:
   - Add `env: string;` to `CreateAlertRuleRequest` interface after `clusterId`

2. Edit `frontend/src/pages/AlertRules/AlertRuleForm.tsx`:
   - Add hidden Form.Item for `env` field with default value "production"
   - OR derive env from a cluster's associated environment
   - Ensure `env` is included in the payload at line 127-130
</action>
<acceptance_criteria>
- CreateAlertRuleRequest type includes `env: string`
- AlertRuleForm includes `env` field in payload
</acceptance_criteria>
</task>

<task type="fix">
<name>Fix BLOCKER 2: Pass proper env in Delete method</name>
<files>
  - services/alert_rule_service.go
</files>
<action>
Edit `services/alert_rule_service.go`:
- Line 153: Change `s.SyncToConfigMap(rule.ClusterID, "")` to `s.SyncToConfigMap(rule.ClusterID, "default")`
- Line 161: Change `s.TriggerPrometheusReload(rule.ClusterID, "")` to `s.TriggerPrometheusReload(rule.ClusterID, "default")`
</action>
<acceptance_criteria>
- Delete method passes "default" instead of empty string to SyncToConfigMap and TriggerPrometheusReload
</acceptance_criteria>
</task>

<task type="fix">
<name>Fix WARNING 1: Correct navigation path after save</name>
<files>
  - frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx
  - frontend/src/pages/AlertRules/AlertRuleEditPage.tsx
</files>
<action>
1. Edit `AlertRuleCreatePage.tsx`:
   - Find `navigate('/monitoring/alerts')` in handleSuccess
   - Change to `navigate('/monitoring/alert-rules')`

2. Edit `AlertRuleEditPage.tsx`:
   - Find `navigate('/monitoring/alerts')` in handleSuccess
   - Change to `navigate('/monitoring/alert-rules')`
</action>
<acceptance_criteria>
- Both pages navigate to `/monitoring/alert-rules` on success
</acceptance_criteria>
</task>

---

## Verification

After all fixes:

```bash
# Type check
cd frontend && npx tsc --noEmit

# Check env in types
grep '"env"' frontend/src/types/alertRule.ts

# Check navigation paths
grep '/monitoring/alert-rules' frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx
grep '/monitoring/alert-rules' frontend/src/pages/AlertRules/AlertRuleEditPage.tsx

# Check Delete env values
grep 'SyncToConfigMap.*default' services/alert_rule_service.go
grep 'TriggerPrometheusReload.*default' services/alert_rule_service.go
```

---

## Success Criteria

- [ ] CreateAlertRuleRequest includes `env` field
- [ ] AlertRuleForm includes `env` in submission payload
- [ ] Delete passes "default" env to SyncToConfigMap and TriggerPrometheusReload
- [ ] Create/Edit pages navigate to `/monitoring/alert-rules` on success
- [ ] TypeScript compilation passes with no errors
