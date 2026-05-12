---
name: "alert-rules-env-migration"
description: "Change AlertRule from cluster_id to env association"
type: quick
status: complete
created: 2026-05-12
completed: 2026-05-12
---

# AlertRule env Migration - Complete

## Summary

Successfully migrated AlertRule from `cluster_id` (K8s cluster) to `env` (Prometheus environment) association.

## Changes Made

### Database
- Migration 007: Changed `alert_rules.cluster_id` to `alert_rules.env` (VARCHAR(50))
- Migration 008: Added `cluster_id` to `prometheus_configs` table (references K8s cluster)

### Backend Models
- `models/alert_rule.go`: Replaced `ClusterID uint` with `Env string`
- `models/prometheus_config.go`: Added `ClusterID uint` (which K8s cluster hosts this Prometheus)

### Backend Services
- `services/alert_rule_service.go`:
  - `List(env string)` - queries by env instead of clusterID
  - `SyncToConfigMap(env string)` - looks up cluster from PrometheusConfig via env
  - `TriggerPrometheusReload(env string)` - looks up cluster from PrometheusConfig via env
  - `Create/Update` - uses env field instead of clusterID

### Backend Controllers
- `controllers/alert_rule_controller.go`:
  - `List` - uses `env` query parameter instead of `clusterId`
  - `Create` - request no longer has `clusterId`, uses `env`

### Frontend Types
- `frontend/src/types/alertRule.ts`: Replaced `clusterId` with `env`
- `frontend/src/api/alertRuleApi.ts`: Updated `list` to take `env` instead of `clusterId`
- `frontend/src/hooks/useAlertRules.ts`: Updated `useAlertRules` to take `env` instead of `clusterId`

### Frontend Pages
- `frontend/src/pages/AlertRules/index.tsx`: Uses Prometheus configs for env selection instead of K8s clusters
- `frontend/src/pages/AlertRules/AlertRuleList.tsx`: Takes `env` prop instead of `clusterId`
- `frontend/src/pages/AlertRules/AlertRuleForm.tsx`: Takes `env` prop instead of `clusterId`
- `frontend/src/pages/AlertRules/AlertRuleDetail.tsx`: Shows `env` field
- `frontend/src/pages/AlertRules/AlertRuleCreatePage.tsx`: Uses `env` from URL param
- `frontend/src/pages/AlertRules/AlertRuleEditPage.tsx`: Uses `env` from rule data

### Frontend API
- `frontend/src/api/prometheusConfig.ts`: Added `clusterId` to PrometheusConfig type

## Verification
- Backend `go build ./...` - passed
- Frontend `npx tsc --noEmit` - passed

## Design Notes

The key insight is that `PrometheusConfig.Environment` (dev/staging/prod) now has a `ClusterID` field indicating which K8s cluster hosts that Prometheus. This allows:
1. AlertRule to associate with env (the Prometheus environment)
2. SyncToConfigMap/TriggerPrometheusReload to look up the K8s cluster via PrometheusConfig
