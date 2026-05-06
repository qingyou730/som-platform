---
phase: 18-prometheus-config
plan: "02"
subsystem: frontend
tags: [react, prometheus, tanstack-query, ant-design, typescript]

# Dependency graph
requires:
  - phase: 18-prometheus-config
    provides: PrometheusConfig backend CRUD API (plan 18-01)
provides:
  - PrometheusConfigPage accessible via /monitoring/configs route
  - PrometheusConfigModal for add/edit operations
  - TanStack Query hooks for Prometheus config CRUD
  - getPrometheusURL() for monitoringApi to use database configs
affects: [monitoring-dashboard, phase-18]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "API client pattern: apiClient wrapper with typed interfaces and CRUD methods"
    - "TanStack Query hooks: useQuery + useMutation with cache invalidation"
    - "Modal form pattern: Antd Form + Modal with useEffect reset/edit population"

key-files:
  created:
    - frontend/src/api/prometheusConfig.ts
    - frontend/src/hooks/usePrometheusConfig.ts
    - frontend/src/pages/Monitoring/components/PrometheusConfigModal.tsx
    - frontend/src/pages/Monitoring/components/PrometheusConfigPage.tsx
  modified:
    - frontend/src/App.tsx
    - frontend/src/pages/Monitoring/index.tsx
    - frontend/src/pages/Monitoring/services/monitoringApi.ts

key-decisions:
  - "Followed announcement admin UI pattern (API -> hooks -> modal -> page)"
  - "Added 30s client-side cache for Prometheus configs in monitoringApi to avoid redundant API calls"
  - "Default fallback Prometheus URLs per environment when no config found in database"

patterns-established:
  - "PrometheusConfigPage layout: header with title + add button, Table with pagination, inline edit/delete actions"
  - "PrometheusConfigModal: Form with name/env/url/description/isDefault fields, useEffect to populate form on open"

requirements-completed: [PROMETHEUS-01, PROMETHEUS-02, PROMETHEUS-03]

# Metrics
duration: 1 min
completed: 2026-05-06
---

# Phase 18 Plan 02: Prometheus Config UI Summary

**Prometheus config management UI with CRUD operations, TanStack Query hooks, and database-driven Prometheus URL resolution for monitoring dashboard**

## Performance

- **Duration:** 1 min
- **Started:** 2026-05-06T08:24:54Z
- **Completed:** 2026-05-06T08:26:53Z
- **Tasks:** 6
- **Files modified:** 7

## Accomplishments
- PrometheusConfig API client with full CRUD operations
- TanStack Query hooks (usePrometheusConfigs, useCreate/Update/DeletePrometheusConfig) with cache invalidation
- PrometheusConfigModal component for add/edit with form validation
- PrometheusConfigPage with Table listing, environment color tags, default flag, inline edit/delete
- Route registered at /monitoring/configs, "配置 Prometheus" button in monitoring dashboard header
- monitoringApi.getPrometheusURL() for monitoring dashboard to use database-configured URLs

## Task Commits

Each task was committed atomically:

1. **Task 1: Create API client** - `47bb9af` (feat)
2. **Task 2: Create React hooks** - `61bb6ec` (feat)
3. **Task 3: Create PrometheusConfigModal** - `511bc7c` (feat)
4. **Task 4: Create PrometheusConfigPage** - `4929f38` (feat)
5. **Task 5: Register route and menu** - `9baabc1` (feat)
6. **Task 6: Update monitoringApi** - `b886ab7` (feat)

**Plan metadata:** `7d0d10c` (docs: complete plan 18-01)

## Files Created/Modified
- `frontend/src/api/prometheusConfig.ts` - PrometheusConfig and CreatePrometheusConfigRequest interfaces, prometheusConfigApi with CRUD methods
- `frontend/src/hooks/usePrometheusConfig.ts` - usePrometheusConfigs, useCreate/Update/DeletePrometheusConfig hooks with query cache invalidation
- `frontend/src/pages/Monitoring/components/PrometheusConfigModal.tsx` - Add/Edit modal with Form (name, env, url, description, isDefault)
- `frontend/src/pages/Monitoring/components/PrometheusConfigPage.tsx` - Table page with environment color tags, add/edit/delete, pagination
- `frontend/src/App.tsx` - Added /monitoring/configs route
- `frontend/src/pages/Monitoring/index.tsx` - Added "配置 Prometheus" link button in header
- `frontend/src/pages/Monitoring/services/monitoringApi.ts` - Added getPrometheusURL(env) with 30s cache, imports prometheusConfigApi

## Decisions Made
- Followed announcement admin UI pattern (announcement.ts -> useAnnouncementsAdmin.ts -> AnnouncementModal.tsx -> AnnouncementsPage.tsx)
- Added 30s client-side cache for Prometheus configs in monitoringApi to avoid redundant API calls within same session
- Default fallback Prometheus URLs per environment when no config found in database

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Next Phase Readiness
- All 6 tasks complete, all commits made
- Phase 18 (prometheus-config) complete after plan 18-02
- Ready for next phase

---
*Phase: 18-prometheus-config*
*Completed: 2026-05-06*
