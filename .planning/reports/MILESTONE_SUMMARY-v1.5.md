# Milestone v1.5 — Project Summary

**Generated:** 2026-05-07
**Purpose:** Team onboarding and project review

---

## 1. Project Overview

**SOM-Platform** is a company-wide operations automation unified portal integrating monitoring, CI/CD, automated operations, and approval workflows into a single dashboard. Target users are development and operations teams at medium-sized companies (50-200 people), deployed on Kubernetes.

**v1.5 Goal:** Prometheus 配置与监控看板联动 — Add Prometheus configuration management with multi-environment support, Grafana URL per environment, machine selector, and PromQL query with chart visualization.

**v1.5 delivered:**
- PrometheusConfig model with GrafanaURL field per environment
- Machine selector to filter metrics by specific instance or view all (average)
- PromQL query panel with BarChart visualization using recharts
- Grafana jump uses configured grafanaUrl per environment

---

## 2. Architecture & Technical Decisions

Key decisions made during v1.5:

- **D-35:** Prometheus queries use `avg()` aggregation for global average across all instances. Rationale: display single number for dashboard cards.

- **D-36:** Machine selector queries `/monitoring/instances` API which uses `up{job=~"node-exporter.*"}` to discover node_exporter instances. Rationale: filter out non-node exporters.

- **D-37:** monitoringApi uses 30-second cache for Prometheus configs. Rationale: balance between freshness and API call overhead.

- **D-38:** Grafana URL from database config per environment. Rationale: different environments may have different Grafana instances.

- **D-39:** PromQL query results rendered as BarChart using recharts. Rationale: simple visualization for vector results.

- **D-40:** URL encoding fixed in Prometheus queries using `url.QueryEscape`. Rationale: special characters in PromQL were causing query failures.

---

## 3. Phases Delivered

| Phase | Name | Status | One-Liner |
|-------|------|--------|-----------|
| 18-01 | Prometheus Config Backend | Complete | PrometheusConfig model, service, controller, routes |
| 18-02 | Prometheus Config Frontend | Complete | PrometheusConfigPage, modal, integration |
| 18-03 | Monitoring Dashboard Enhancement | Complete | Grafana URL, machine selector, PromQL chart |

---

## 4. Requirements Coverage

All v1.5 requirements satisfied:

- ✅ **PROMETHEUS-01:** PrometheusConfig model with Environment unique constraint
- ✅ **PROMETHEUS-02:** CRUD API at /api/v1/monitoring/configs
- ✅ **PROMETHEUS-03:** PrometheusConfigService with GetByEnv for multi-environment
- ✅ **PROMETHEUS-04:** GrafanaURL field per environment
- ✅ **PROMETHEUS-05:** Machine selector for instance filtering
- ✅ **PROMETHEUS-06:** PromQL query with chart visualization

**Verification:** 10/10 must-haves verified across all 3 waves. Zero gaps.

---

## 5. Key Decisions Log

| ID | Decision | Phase | Rationale |
|----|----------|-------|-----------|
| D-35 | avg() aggregation for dashboard metrics | 18-03 | Single number for cards |
| D-36 | node-exporter job filter for instances | 18-03 | Filter non-node exporters |
| D-37 | 30s cache for prometheus configs | 18-03 | Balance freshness/overhead |
| D-38 | Grafana URL per environment | 18-03 | Different envs may have different Grafana |
| D-39 | BarChart for PromQL results | 18-03 | Simple visualization |
| D-40 | url.QueryEscape for PromQL | 18-03 | Fix query failures with special chars |

---

## 6. Tech Debt & Deferred Items

**No gaps found in v1.5.** All phases verified with zero must-have failures.

**Deferred to future milestones:**
- EMAIL-01: Send email notification on approval/rejection
- AUDIT-01: Complete user action audit log
- LDAP-01: LDAP authentication integration
- BULK-01: Bulk role assignment
- Role CRUD API (create/edit/delete roles)
- Grafana iframe embedding (requires Grafana `allow_embedding=true`)

---

## 7. Getting Started

**Run the project:**
```bash
# Backend (Go 1.24+)
cd backend && go run main.go

# Frontend (Node 18+)
cd frontend && npm install && npm run dev
```

**Key directories:**
- `backend/controllers/` — HTTP handlers
- `backend/services/` — Business logic
- `backend/models/` — Database models
- `backend/routes/` — Route registration
- `backend/pkg/monitoring/` — Prometheus client
- `frontend/src/pages/Monitoring/` — Monitoring pages
- `frontend/src/api/` — API clients

**Tests:**
```bash
# Backend
cd backend && go build

# Frontend
cd frontend && npm run build
```

**Where to look first:**
- `frontend/src/pages/Monitoring/index.tsx` — Main monitoring dashboard
- `frontend/src/pages/Monitoring/services/monitoringApi.ts` — API integration
- `backend/pkg/monitoring/prometheus.go` — Prometheus client
- `backend/models/prometheus_config.go` — Config model

---

## Stats

- **Timeline:** 2026-05-06 ~ 2026-05-07
- **Phases:** 3/3 complete (18-01, 18-02, 18-03)
- **Plans:** 3/3 complete
- **Commits:** ~20 commits for v1.5
- **Files changed:** 15 files
- **Contributors:** 陈军翰 (single contributor this milestone)

**Files created/modified:**
- Backend: `models/prometheus_config.go`, `controllers/prometheus_config_controller.go`, `pkg/monitoring/prometheus.go`, `routes/monitoring.go`
- Frontend: `api/prometheusConfig.ts`, `pages/Monitoring/index.tsx`, `pages/Monitoring/services/monitoringApi.ts`, `pages/Monitoring/hooks/useMetrics.ts`, `pages/Monitoring/components/GrafanaPanel.tsx`, `pages/Monitoring/components/PrometheusConfigModal.tsx`
