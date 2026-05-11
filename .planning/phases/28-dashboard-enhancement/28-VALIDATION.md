---
phase: 28
slug: dashboard-enhancement
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-05-11
---

# Phase 28 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Go standard `testing` package (backend), Jest/Vitest (frontend) |
| **Config file** | None — use test database fixtures (backend) |
| **Quick run command** | `go test ./services/... -run Dashboard -v && go test ./middleware/... -run OnlineTracker -v` |
| **Full suite command** | `go test ./... -count=1` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** Run `go test ./... -run {TestName} -x`
- **After every plan wave:** Run `go test ./... -count=1`
- **Before `/gsd-verify-work`:** Full suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 28-01-01 | 01 | 1 | DASH-01, DASH-02 | — | N/A (middleware, no auth changes) | unit | `grep -c "func OnlineTracker\|ZAdd\|users:online" middleware/online_tracker.go` | ✅ | ⬜ pending |
| 28-01-02 | 01 | 1 | DASH-01, DASH-03, DASH-04, DASH-05, DASH-06 | — | N/A (service layer) | unit | `grep -c "func.*DashboardService\|GetOnlineUsers\|GetActiveRoles\|GetMonitoringNodes\|GetExecutionStats" services/dashboard_svc.go` | ✅ | ⬜ pending |
| 28-01-03 | 01 | 1 | DASH-07 | — | N/A (controller/route) | unit | `grep -c "func.*DashboardController\|RegisterDashboardRoutes" controllers/dashboard_controller.go routes/dashboard_routes.go` | ✅ | ⬜ pending |
| 28-01-04 | 01 | 1 | DASH-07 | — | JWT auth on all dashboard routes | integration | `grep -c "OnlineTracker\|RegisterDashboardRoutes" routes/router.go` | ✅ | ⬜ pending |
| 28-02-01 | 02 | 2 | DASH-07, DASH-08 | — | N/A (frontend) | unit | `grep -c "getOnlineUsers\|getActiveRoles\|getMonitoringNodes\|getExecutionStats" frontend/src/api/dashboard.ts` | ✅ | ⬜ pending |
| 28-02-02 | 02 | 2 | DASH-07, DASH-08 | — | N/A (frontend) | unit | `grep -c "useQuery.*dashboard\|refetchInterval.*60000" frontend/src/pages/DashboardPage.tsx` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `services/dashboard_svc_test.go` — unit tests for DashboardService (DASH-01, DASH-03, DASH-04, DASH-05, DASH-06)
- [ ] `middleware/online_tracker_test.go` — unit tests for OnlineTracker (DASH-02)
- [ ] `frontend/src/api/dashboard.test.ts` — unit tests for dashboard API client (DASH-07, DASH-08)
- [ ] Framework install: already satisfied (Go testing + existing test infra + Jest in frontend)

*If none: "Existing infrastructure covers all phase requirements."*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual verification of dashboard cards showing real data | DASH-07 | Requires running frontend dev server and browser inspection | 1. Start frontend: `cd frontend && npm run dev` 2. Open http://localhost:5173 3. Verify all 4 stat cards show non-zero values and refresh every 60s |

*If none: "All phase behaviors have automated verification."*

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
