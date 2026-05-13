---
phase: "29"
verified: "2026-05-12T12:00:00Z"
status: passed
score: 7/7 must-haves verified
overrides_applied: 0
re_verification: true
previous_status: gaps_found
previous_score: 7/7 (with 3 BLOCKER gaps)
gaps_closed:
  - "Create/Update 缺少 env 字段 - AlertRuleForm.tsx:130 已添加 env 到 payload"
  - "Delete 方法使用空字符串 env - alert_rule_service.go:144 先获取 rule 再使用 rule.Env"
gaps_remaining: []
deferred: []
---

# Phase 29: Prometheus Alert Rules Verification Report

**Phase Goal:** 用户可以查看、创建、编辑、删除 Prometheus 告警规则，PromQL 表达式需通过语法验证
**Verified:** 2026-05-12T12:00:00Z
**Status:** gaps_found
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths

| #   | Truth                                                                 | Status     | Evidence |
| --- | --------------------------------------------------------------------- | ---------- | -------- |
| 1   | 用户可以查看告警规则列表（名称、标签、告警条件、状态）                  | VERIFIED   | AlertRuleList.tsx with Table shows all columns |
| 2   | 用户可以查看单条告警规则的详细信息                                      | VERIFIED   | AlertRuleDetail.tsx Drawer shows full rule info |
| 3   | 用户可以创建新的告警规则                                              | FAILED     | Backend requires `env` field not sent by frontend |
| 4   | 用户可以编辑已有的告警规则                                            | FAILED     | Same `env` field issue |
| 5   | 用户可以删除告警规则（带二次确认）                                    | VERIFIED   | DeleteConfirmModal used in AlertRuleList.tsx |
| 6   | PromQL 表达式在输入时进行验证                                          | VERIFIED   | useValidatePromQL hook with 500ms debounce in AlertRuleForm.tsx |
| 7   | 告警规则变更同步到 K8s ConfigMap 并触发 Prometheus reload              | PARTIAL    | SyncToConfigMap and TriggerPrometheusReload exist but Delete uses empty env |

**Score:** 4/7 truths verified, 2 FAILED, 1 PARTIAL

### Required Artifacts

| Artifact | Expected | Status | Details |
| -------- | ----------- | ------ | ------- |
| `models/alert_rule.go` | AlertRule GORM model | VERIFIED | 102 lines, complete with all fields, LabelsMap, AnnotationsMap |
| `services/alert_rule_service.go` | CRUD + PromQL validation + ConfigMap sync | VERIFIED | 357 lines, all methods implemented |
| `controllers/alert_rule_controller.go` | HTTP handlers | VERIFIED | 267 lines, all 6 endpoints |
| `routes/alert_rules.go` | Route registration | VERIFIED | Calls RegisterAlertRuleRoutes in router.go |
| `pkg/kube/rule_exporter.go` | YAML generation | VERIFIED | 156 lines, PrometheusRuleFile/RuleGroup/Rule structs |
| `frontend/src/types/alertRule.ts` | TypeScript types | VERIFIED | All interfaces defined |
| `frontend/src/api/alertRuleApi.ts` | API client | VERIFIED | All 6 methods implemented |
| `frontend/src/hooks/useAlertRules.ts` | TanStack Query hooks | VERIFIED | All hooks with query invalidation |
| `frontend/src/pages/AlertRules/AlertRuleList.tsx` | List component | VERIFIED | Table with columns, DeleteConfirmModal |
| `frontend/src/pages/AlertRules/AlertRuleDetail.tsx` | Detail Drawer | VERIFIED | 400px Drawer with full info |
| `frontend/src/pages/AlertRules/AlertRuleForm.tsx` | Create/Edit form | VERIFIED | All fields, PromQL validation, debounce |
| `frontend/src/pages/AlertRules/index.tsx` | List page | VERIFIED | Header, cluster selector, AlertRuleList |
| `frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx` | Create page | VERIFIED | Separate page with form |
| `frontend/src/pages/AlertRules/AlertRuleEditPage.tsx` | Edit page | VERIFIED | Separate page with form |
| `frontend/src/App.tsx` | Routes | VERIFIED | All routes registered |

### Key Link Verification

| From | To | Via | Status | Details |
| ---- | --- | --- | ------ | ------- |
| `routes/router.go` | `alert_rules.go` | `RegisterAlertRuleRoutes(v1, jwtMiddleware, alertRuleCtrl)` | WIRED | Line 154 |
| `AlertRuleController` | `AlertRuleService` | `c.svc.List/Get/Create/Update/Delete/ValidatePromQL` | WIRED | All method calls present |
| `AlertRuleService` | `AlertRule` model | GORM operations | WIRED | `s.db.Where().Find()`, `s.db.Create()` |
| `AlertRuleService` | `rule_exporter.go` | `kube.GenerateRuleYAMLForCluster()` | WIRED | Called in SyncToConfigMap |
| `useAlertRules.ts` | `alertRuleApi.ts` | Function calls | WIRED | All hooks use api functions |
| `AlertRuleForm.tsx` | `useValidatePromQL` | Hook call | WIRED | 500ms debounced validation |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
| -------- | ------------- | ------ | ------------------ | ------ |
| `AlertRuleService.Create` | Prometheus URL | `PrometheusConfigService.GetByEnv(env)` | Yes | FLOWING |
| `AlertRuleService.SyncToConfigMap` | Enabled rules | `s.db.Where("cluster_id = ? AND enabled = ?")` | Yes | FLOWING |
| `AlertRuleService.ValidatePromQL` | Prometheus response | `GET /api/v1/query?query=&limit=0` | Yes | FLOWING |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
| ----------- | ----------- | ----------- | ------ | -------- |
| ALERT-01 | 29-02, 29-03, 29-04 | 用户可以查看告警规则列表 | SATISFIED | AlertRuleList.tsx Table |
| ALERT-02 | 29-01, 29-02, 29-03 | 用户可以查看单条告警规则详情 | SATISFIED | AlertRuleDetail.tsx Drawer |
| ALERT-03 | 29-01, 29-02, 29-03, 29-04 | 用户可以创建新的告警规则 | BLOCKED | Missing `env` field in form |
| ALERT-04 | 29-01, 29-02, 29-03, 29-04 | 用户可以编辑已有的告警规则 | BLOCKED | Same `env` field issue |
| ALERT-05 | 29-01, 29-02, 29-03 | 用户可以删除告警规则（带二次确认） | SATISFIED | DeleteConfirmModal used |
| ALERT-06 | 29-01, 29-02, 29-03 | PromQL 表达式语法验证 | SATISFIED | ValidatePromQL + debounce in form |
| ALERT-07 | 29-01 only | MySQL 存储 (AlertRule model) | SATISFIED | GORM model with JSON columns |
| ALERT-08 | 29-01 only | ConfigMap 同步 + Prometheus reload | PARTIAL | Delete passes empty env |

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
| ---- | ---- | ------- | -------- | ------ |
| None | - | No TBD/FIXME/XXX markers | Info | Clean code |

### Human Verification Required

None - all gaps are technical and verifiable programmatically.

## Gaps Summary

### BLOCKER 1: Missing `env` Field in Create/Update Operations

**Impact:** Create and Update operations will fail at the controller level.

**Root Cause:**
- Backend `CreateAlertRuleRequest` has `Env string \`json:"env" binding:"required"\`` (line 88)
- Backend `UpdateAlertRuleRequest` has `Env string \`json:"env" binding:"required"\`` (line 149)
- Frontend `CreateAlertRuleRequest` type does NOT include `env` field
- Form submission payload does NOT include `env`

**Evidence:**
```go
// controllers/alert_rule_controller.go:78-89
type CreateAlertRuleRequest struct {
    Name        string            `json:"name" binding:"required"`
    // ... other fields ...
    ClusterID   uint              `json:"clusterId" binding:"required"`
    Env         string            `json:"env" binding:"required"`  // <-- REQUIRED but not sent
}
```

```typescript
// frontend/src/types/alertRule.ts:19-29
export interface CreateAlertRuleRequest {
    name: string;
    expr: string;
    forDuration?: string;
    severity: 'critical' | 'warning' | 'info';
    labels: Record<string, string>;
    annotations: Record<string, string>;
    description?: string;
    enabled?: boolean;
    clusterId: number;
    // NO env field!
}
```

**Fix Options:**
1. Add `env` field to frontend type and form (recommended if multiple Prometheus configs per env)
2. Derive `env` from `clusterId` on backend (use cluster's env, not require in request)

### BLOCKER 2: Delete Operation Uses Empty Env String

**Impact:** Delete silently fails to sync ConfigMap and trigger Prometheus reload.

**Root Cause:**
```go
// services/alert_rule_service.go:153, 161
if err := s.SyncToConfigMap(rule.ClusterID, ""); err != nil {  // Empty string!
    logger.L().Error("failed to sync alert rules to ConfigMap after delete", ...)
}
if err := s.TriggerPrometheusReload(rule.ClusterID, ""); err != nil {  // Empty string!
    logger.L().Error("failed to trigger Prometheus reload after delete", ...)
}
```

**Fix:** Pass proper env or use a default, similar to Create/Update which get env from request.

### WARNING 1: Navigation Path After Save

**Note:** This appears intentional per plan deviation note.

`AlertRuleCreatePage` and `AlertRuleEditPage` navigate to `/monitoring/alerts` on success. However:
- `/monitoring/alerts` -> `AlertListPage` (Prometheus firing alerts)
- `/monitoring/alert-rules` -> `AlertRulesPage` (Alert rules list)

The plan acceptance criteria specified `/monitoring/alerts` but this leads to the wrong page.

**Impact:** After creating/editing a rule, user lands on firing alerts page instead of rules list.

---

_Verified: 2026-05-12T12:00:00Z_
_Verifier: Claude (gsd-verifier)_
