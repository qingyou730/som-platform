---
status: testing
phase: 02-core-platform-production
source:
  - 02-01-SUMMARY.md
  - 02-02-SUMMARY.md
  - 02-03-SUMMARY.md
  - 02-04-SUMMARY.md
  - 02-05-SUMMARY.md
  - 02-06-SUMMARY.md
started: 2026-04-22T06:45:00+08:00
updated: 2026-04-22T07:00:00+08:00
---

## Current Test

number: 9
name: Monitoring Dashboard UI
expected: |
  Open http://localhost:5173/monitoring.
  Page shows a grid of metric cards (CPU, Memory, Disk, Network).
  Top has environment selector (dev/staging/prod).
  SSE status indicator shows connected.
  Page loads without console errors.
awaiting: user response

## Tests

### 1. Cold Start Smoke Test
expected: Kill any running server/service. Clear ephemeral state (temp DBs, caches, lock files). Start MySQL Docker, then start backend (go run main.go) and frontend (npm run dev). Backend boots without errors, returns {"code":0} from /health. Frontend loads at localhost:5173 without errors.
result: pass

### 2. Prometheus Metrics API
expected: "curl http://localhost:8080/api/v1/monitoring/metrics/summary?token=$TOKEN returns JSON with cpu, memory, disk, networkRx, networkTx fields. Response follows {code, message, data} format."
result: pass

### 3. Alertmanager Webhook
expected: "POST http://localhost:8080/api/v1/alerts/webhook with Alertmanager payload creates an alert in the database. GET /api/v1/alerts returns the new alert with status=firing."
result: pass

### 4. Alert Status Update
expected: "PUT http://localhost:8080/api/v1/alerts/:id/status with {\"status\":\"acknowledged\"} updates alert status and returns success response."
result: pass

### 5. Server Asset CRUD
expected: "POST /api/v1/assets/servers creates a server. GET /api/v1/assets/servers lists it. PUT /api/v1/assets/servers/:id updates it. DELETE /api/v1/assets/servers/:id removes it."
result: pass

### 6. Service Asset CRUD
expected: "POST /api/v1/assets/services creates a service. GET /api/v1/assets/services lists it. PUT /api/v1/assets/services/:id updates it. DELETE /api/v1/assets/services/:id removes it."
result: pass

### 7. Tag Management
expected: "POST /api/v1/assets/tags creates a tag with name and color. GET /api/v1/assets/tags lists it. DELETE /api/v1/assets/tags/:id removes it."
result: pass

### 8. SSE Real-Time Updates
expected: "GET /api/v1/sse/metrics returns a Server-Sent Events stream. After sending an alert webhook, the SSE stream receives an event with alert data within 5 seconds."
result: pending

### 9. Monitoring Dashboard UI
expected: "Open http://localhost:5173/monitoring. Page shows a grid of metric cards (CPU, Memory, Disk, Network). Top has environment selector (dev/staging/prod). SSE status indicator shows connected. Page loads without console errors."
result: pending

### 10. Grafana Panel Integration
expected: "On /monitoring page, a Grafana panel is visible with an iframe showing Grafana dashboard. Refresh and Jump to Grafana buttons are present."
result: pending

### 11. Alert Management UI
expected: "Open http://localhost:5173/monitoring/alerts. Shows alert list table with columns: Name, Severity, Status, Instance, StartsAt, Actions. Status filter dropdown and Severity filter dropdown work. Clicking Acknowledge on a firing alert changes its status."
result: pending

### 12. Asset Overview UI
expected: "Open http://localhost:5173/assets. Shows three tabs: Servers, Services, Tags. Servers tab shows table with hostname, IP, status, IDC, tags columns and Add Server button. Clicking Add Server opens a form modal."
result: pending

### 13. K8s Health Check Endpoints
expected: "curl http://localhost:8080/health/live returns {"code":0,"message":"success","data":{"status":"ok"}}. curl http://localhost:8080/health/ready returns {"code":0} with {"status":"ok"} when DB is connected."
result: pass

## Summary

total: 13
passed: 8
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps

- truth: "models/init.go AutoMigrate does not include Phase 2 models"
  status: resolved
  reason: "Fixed by adding Server, Service, AssetTag, Alert to AutoMigrate in models/init.go"
  severity: major
  test: 3
  root_cause: "AutoMigrate only included Phase 1 models, Phase 2 models were missing"
  fix_commit: "models/init.go updated with Phase 2 models"
