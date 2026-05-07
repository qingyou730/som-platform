# Phase 18 Wave 3 Summary

**Phase:** 18-prometheus-config
**Plan:** 03
**Completed:** 2026-05-06
**Status:** ✅ Complete

## Changes Made

### 1. Backend Changes

#### models/prometheus_config.go
- Added `GrafanaURL` field to `PrometheusConfig` struct
- Updated `PrometheusConfigResponse` to include `GrafanaURL`
- Updated `ToResponse()` method to include `GrafanaURL`

#### controllers/prometheus_config_controller.go
- Added `GrafanaURL` field to `CreatePrometheusConfigRequest` struct
- Updated `Create` handler to set `GrafanaURL` on the model
- Added `GetInstances` handler for fetching machine list from Prometheus

#### pkg/monitoring/prometheus.go
- Fixed URL encoding in `QueryInstant` and `QueryRange` using `url.QueryEscape`
- Added `GetInstances` method to query available node_exporter instances
- Updated `GetMetricSummary` to support instance filtering
- Changed aggregation to `avg()` for global average across all instances

#### routes/monitoring.go
- Added `/instances` route for getting available instances

### 2. Frontend Changes

#### frontend/src/api/prometheusConfig.ts
- Added `grafanaUrl?: string` to `PrometheusConfig` interface
- Added `grafanaUrl?: string` to `CreatePrometheusConfigRequest` interface

#### frontend/src/pages/Monitoring/components/PrometheusConfigModal.tsx
- Added Grafana URL input field with placeholder
- Updated form to handle grafanaUrl for both create and edit

#### frontend/src/pages/Monitoring/services/monitoringApi.ts
- Changed `getGrafanaURL` to read from prometheus configs instead of backend API
- Added `getInstances(env)` method
- Updated `getMetricSummary` to accept optional instance parameter

#### frontend/src/pages/Monitoring/components/GrafanaPanel.tsx
- Added `currentGrafanaUrl` prop
- Updated jump handler to use configured Grafana URL
- Fixed empty URL warning by showing placeholder message

#### frontend/src/pages/Monitoring/index.tsx
- Added `grafanaUrl` state
- Added `useEffect` to fetch Grafana URL when environment changes
- Added PromQL query panel with BarChart visualization using recharts
- Added machine selector dropdown to filter by specific instance
- Integrated dynamic Grafana URL with GrafanaPanel

#### frontend/src/pages/Monitoring/hooks/useMetrics.ts
- Updated `useMetrics` hook to accept optional instance parameter

### 3. Database Migration

- Added `grafana_url` column to `prometheus_configs` table

### 4. Dependencies

- Installed `recharts` for chart visualization

## Verification

| Test | Result |
|------|--------|
| Backend compiles | ✅ Pass |
| Frontend builds | ✅ Pass |
| API returns grafanaUrl | ✅ Pass |
| Database migration | ✅ Pass |
| Instance list from Prometheus | ✅ Pass |
| Metrics with instance filter | ✅ Pass |
| PromQL query with chart | ✅ Pass |

## Features Implemented

1. **Prometheus 配置管理** - 每环境可配置独立的 Grafana URL
2. **机器选择器** - 可选择查看全部机器平均或特定机器指标
3. **PromQL 查询** - 支持自定义查询并以图表展示结果
4. **Grafana 跳转** - 根据环境配置跳转到对应 Grafana 面板

## Artifacts Created

- `.planning/phases/18-prometheus-config/18-03-PLAN.md` - Execution plan

## Artifacts Modified

- `models/prometheus_config.go`
- `controllers/prometheus_config_controller.go`
- `pkg/monitoring/prometheus.go`
- `routes/monitoring.go`
- `frontend/src/api/prometheusConfig.ts`
- `frontend/src/pages/Monitoring/components/PrometheusConfigModal.tsx`
- `frontend/src/pages/Monitoring/services/monitoringApi.ts`
- `frontend/src/pages/Monitoring/components/GrafanaPanel.tsx`
- `frontend/src/pages/Monitoring/index.tsx`
- `frontend/src/pages/Monitoring/hooks/useMetrics.ts`
