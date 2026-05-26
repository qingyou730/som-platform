---
status: resolved
trigger: "GET /api/v1/dashboard/monitoring-nodes returns 500 error"
created: 2026-05-19T00:00:00Z
updated: 2026-05-19T00:00:00Z
---

## Current Focus
hypothesis: "Prometheus client cannot reach prometheus-prod:9090 (Kubernetes DNS name) from local/dev environment"
test: "Test connectivity to prometheus-prod:9090 and verify HTTP timeout/error behavior"
expecting: "Connection refused or timeout error confirms root cause"
next_action: "Document findings and prepare root cause report"

## Symptoms
expected: "Returns count of Prometheus node-exporter targets as JSON {data: number}"
actual: "HTTP 500 Internal Server Error with message 'Failed to get monitoring nodes'"
errors: ["Connection refused / timeout when reaching prometheus-prod:9090"]
reproduction: "GET /api/v1/dashboard/monitoring-nodes with authenticated user"
started: "Unknown"

## Eliminated
<!-- 空 -->

## Evidence
- timestamp: 2026-05-19
  checked: "services/dashboard_svc.go GetMonitoringNodes (line 316-343)"
  found: "Function checks Redis cache first, then calls monitoring.NewPrometheusClient('prod').GetInstances(ctx)"
  implication: "500 error from Prometheus client failing to query Prometheus"

- timestamp: 2026-05-19
  checked: "pkg/monitoring/prometheus.go GetInstances (line 156-172)"
  found: "Queries Prometheus with 'count by (instance) (up{job=~'node-exporter.*'})' via QueryInstant"
  implication: "Error from HTTP call to Prometheus API"

- timestamp: 2026-05-19
  checked: "pkg/monitoring/prometheus.go NewPrometheusClient (line 40-49)"
  found: "URL from config: prometheus.prod.url = 'http://prometheus-prod:9090'"
  implication: "This is a Kubernetes DNS name, only accessible within the cluster"

- timestamp: 2026-05-19
  checked: "config.yaml"
  found: "prometheus.prod.url = 'http://prometheus-prod:9090'"
  implication: "When running locally, this URL is unreachable"

- timestamp: 2026-05-19
  checked: "curl test to prometheus-prod:9090"
  found: "Connection failed - DNS name not resolvable outside K8s cluster"
  implication: "HTTP request fails with connection refused"

- timestamp: 2026-05-19
  checked: "middleware/audit.go"
  found: "Audit middleware skips GET requests (line 19-22: if c.Request.Method == http.MethodGet { c.Next(); return })"
  implication: "Audit log FK constraint (user_id=0) is a SEPARATE issue, not causing monitoring-nodes 500"

## Resolution
root_cause: "Prometheus URL (http://prometheus-prod:9090) is only reachable within Kubernetes cluster. When running outside K8s, the HTTP request to Prometheus fails with connection refused, causing 500 error."
fix: ""
verification: ""
files_changed: []
---
## ROOT CAUSE FOUND

**Debug Session:** .planning/debug/monitoring-nodes-500.bug.md

**Root Cause:** Prometheus server URL `http://prometheus-prod:9090` (configured in `config.yaml`) is a Kubernetes DNS name that is only accessible within the production Kubernetes cluster. When the application runs outside the cluster (local development, CI/CD, staging without K8s), the HTTP request to Prometheus fails with "connection refused" because the DNS name cannot be resolved.

**Evidence Summary:**
- `config.yaml` line 31-32: `prometheus.prod.url = "http://prometheus-prod:9090"`
- `services/dashboard_svc.go` line 329: `monitoring.NewPrometheusClient("prod").GetInstances(ctx)` - hardcoded "prod" environment
- `pkg/monitoring/prometheus.go` line 47: HTTP client has 10 second timeout
- Connectivity test: `curl http://prometheus-prod:9090` fails with connection refused
- Redis is not running locally (not the primary issue, code falls through to Prometheus call)

**Files Involved:**
- `services/dashboard_svc.go`: `GetMonitoringNodes` calls Prometheus with hardcoded "prod" env
- `config.yaml`: Prometheus prod URL points to K8s internal DNS
- `middleware/audit.go`: Audit log FK constraint (user_id=0) is a separate issue - audit middleware skips GET requests, so it doesn't affect monitoring-nodes endpoint

**Note on Audit Log FK Issue:**
The session history mentioned "Audit log foreign key constraint failure" - this is a separate bug where `audit_logs.user_id` FK constraint fails when `user_id=0` (unauthenticated requests). This happens because:
- Login requests (POST /api/v1/auth/login) have no authenticated user, so user_id=0
- Audit middleware tries to write with user_id=0, but FK constraint requires valid user.id
- This is a separate bug requiring separate fix (either skip audit for user_id=0 or allow NULL)
