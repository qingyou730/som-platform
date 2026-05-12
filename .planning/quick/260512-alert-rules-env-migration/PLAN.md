---
name: "alert-rules-env-migration"
description: "Change AlertRule from cluster_id to env association"
type: quick
status: in-progress
created: 2026-05-12
---

# AlertRule env Migration Plan

## Problem Summary

AlertRule currently uses `cluster_id` to associate with K8s cluster, but:
- Prometheus configs are associated with `env` (dev/staging/prod)
- User confirmed: AlertRule should associate with `env`, not `cluster_id`
- SyncToConfigMap/TriggerPrometheusReload need a K8s cluster to work

## Solution

1. Add `cluster_id` to `PrometheusConfig` (which K8s cluster hosts this Prometheus)
2. Change `AlertRule.ClusterID` → `AlertRule.Env` (string, references PrometheusConfig.Environment)
3. Update service methods to lookup cluster from env via PrometheusConfig

## Changes Required

### Database Migration
- Add `cluster_id` to `prometheus_configs` table
- Add `env` column to `alert_rules` table (replacing `cluster_id`)

### Backend

**models/alert_rule.go:**
- Remove `ClusterID uint`
- Add `Env string`

**models/prometheus_config.go:**
- Add `ClusterID uint` (which K8s cluster hosts this Prometheus)

**services/prometheus_config_service.go:**
- Update `GetByEnv` to return cluster info

**services/alert_rule_service.go:**
- `List(env)` - query by env instead of clusterID
- `Create` - save env instead of clusterID
- `SyncToConfigMap(env)` - lookup cluster from env via PrometheusConfig
- `TriggerPrometheusReload(env)` - lookup cluster from env via PrometheusConfig

**controllers/alert_rule_controller.go:**
- Update request/response types to use env

### Frontend

**frontend/src/types/alertRule.ts:**
- Change `clusterId` to `env` in types

**frontend/src/pages/AlertRules/:**
- Update forms and lists to use env selector instead of cluster selector

---

## Task Breakdown

<task type="db">
<name>Database Migration</name>
<action>
1. Create migration to add cluster_id to prometheus_configs
2. Create migration to add env to alert_rules and remove cluster_id
</action>
</task>

<task type="backend">
<name>Backend Model Changes</name>
<files>
  - models/alert_rule.go
  - models/prometheus_config.go
</files>
<action>
1. AlertRule: replace ClusterID with Env string
2. PrometheusConfig: add ClusterID uint
</action>
</task>

<task type="backend">
<name>Backend Service Changes</name>
<files>
  - services/alert_rule_service.go
  - services/prometheus_config_service.go
</files>
<action>
1. Update service methods to use env instead of clusterId
2. Add helper to lookup cluster from env
3. Update SyncToConfigMap and TriggerPrometheusReload to lookup cluster by env
</action>
</task>

<task type="backend">
<name>Backend Controller Changes</name>
<files>
  - controllers/alert_rule_controller.go
</files>
<action>
1. Update List API to query by env parameter
2. Update Create/Update to use env field
</action>
</task>

<task type="frontend">
<name>Frontend Type Changes</name>
<files>
  - frontend/src/types/alertRule.ts
</files>
<action>
1. Replace clusterId with env in AlertRule type
2. Update CreateAlertRuleRequest to use env
</action>
</task>

<task type="frontend">
<name>Frontend Page Updates</name>
<files>
  - frontend/src/pages/AlertRules/
</files>
<action>
1. Update form to use env selector
2. Update list page to query by env
</action>
</task>

---

## Success Criteria

- [ ] Database migration runs successfully
- [ ] AlertRule uses `env` instead of `clusterId`
- [ ] PrometheusConfig knows which K8s cluster it runs on
- [ ] SyncToConfigMap works by looking up cluster from env
- [ ] TriggerPrometheusReload works by looking up cluster from env
- [ ] Frontend displays and edits env correctly
- [ ] TypeScript compilation passes
