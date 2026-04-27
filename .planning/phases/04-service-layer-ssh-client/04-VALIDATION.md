---
phase: 04
slug: service-layer-ssh-client
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-04-23
---

# Phase 04 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | go test (Go standard library testing) |
| **Config file** | none — Wave 0 installs |
| **Quick run command** | `go test ./services/... -run TestExecution -v` |
| **Full suite command** | `go test ./...` |
| **Estimated runtime** | ~30 seconds |

---

## Sampling Rate

- **After every task commit:** Run `go test ./services/... -run TestExecution -v`
- **After every plan wave:** Run `go test ./...`
- **Before `/gsd:verify-work`:** Full suite must be green
- **Max feedback latency:** 60 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 04-01-01 | 01 | 1 | EXEC-01 | unit | `go test ./services/... -run TestExecutionSubmit` | W0 | ⬜ pending |
| 04-01-02 | 01 | 1 | EXEC-03 | unit | `go test ./services/... -run TestExecutionStatus` | W0 | ⬜ pending |
| 04-01-03 | 01 | 1 | EXEC-07 | unit | `go test ./services/... -run TestExecutionCancel` | W0 | ⬜ pending |
| 04-02-01 | 02 | 2 | EXEC-02 | unit | `go test ./services/... -run TestSerialExecution` | W0 | ⬜ pending |
| 04-02-02 | 02 | 2 | PERM-01 | unit | `go test ./services/... -run TestAdminOnly` | W0 | ⬜ pending |
| 04-02-03 | 02 | 2 | PERM-02 | unit | `go test ./services/... -run TestUserReadAccess` | W0 | ⬜ pending |
| 04-02-04 | 02 | 2 | EXEC-07 | unit | `go test ./services/... -run TestContextCancellation` | W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `services/execution_svc_test.go` — unit tests for Execution CRUD and status
- [ ] `services/execution_worker_test.go` — unit tests for worker queue and serial execution
- [ ] `services/ssh_executor_test.go` — unit tests for SSH execution and cancellation
- [ ] `go get github.com/redis/go-redis/v9@latest` — Redis client dependency
- [ ] `go get github.com/sony/sonyflake@latest` — Snowflake ID dependency

*If none: "Existing infrastructure covers all phase requirements."*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Actual SSH execution on remote host | EXEC-01, EXEC-02 | Requires live SSH server with credentials | Run integration test against test server: `ssh -o StrictHostKeyChecking=no testuser@localhost` |
| Redis queue durability | EXEC-01 | Requires Redis instance | Manual: `docker-compose up -d redis && go test ./services/... -run TestQueue` |

*If none: "All phase behaviors have automated verification."*

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
