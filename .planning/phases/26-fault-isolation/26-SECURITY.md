---
phase: 26
slug: fault-isolation
status: verified
threats_open: 0
asvs_level: 1
created: 2026-05-09
---

# Phase 26 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| goroutine -> main | K8s API calls in goroutines send results via channel; panic recovered per goroutine | Result structs + error codes |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-26-01 | Denial of Service | GetClusterOverview goroutines | mitigate | Per-call 5s timeout via context.WithTimeout; goroutines cancelled when ctx expires | closed |
| T-26-02 | Elevation of Privilege | Goroutine panic | mitigate | defer recover() in goroutine prevents panic扩散; returns error instead | closed |
| T-26-03 | Information Disclosure | Partial data leakage | accept | Data fields are K8s resource counts (not sensitive); warnings only show error codes | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| T-26-03 | Information Disclosure | K8s resource counts (nodeCount, namespaceCount, pod stats) are not sensitive. Warnings only contain error codes and Chinese user-facing messages per PartialError struct. | Claude Code | 2026-05-09 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-05-09 | 3 | 3 | 0 | gsd-security-auditor |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-05-09
