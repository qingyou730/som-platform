---
phase: 27
slug: k8s
status: verified
threats_open: 0
asvs_level: 1
created: 2026-05-11
---

# Phase 27 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

---

## Trust Boundaries

| Boundary | Description | Data Crossing |
|----------|-------------|---------------|
| client -> K8s API | Untrusted input (resourceVersion) crosses here | resourceVersion (non-sensitive optimistic locking token) |
| Frontend -> Backend API | resourceVersion crosses here | resourceVersion |

---

## Threat Register

| Threat ID | Category | Component | Disposition | Mitigation | Status |
|-----------|----------|-----------|-------------|------------|--------|
| T-27-01 | Information Disclosure | DeploymentDetailPage | accept | resourceVersion is not sensitive, only used for optimistic locking | closed |
| T-27-02 | Denial of Service | scaleMutation retry loop | mitigate | `retry: false` on all 3 mutations (scale/restart/delete); no retry loop | closed |

*Status: open · closed*
*Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party)*

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| T-27-01 | Information Disclosure | resourceVersion is a non-sensitive K8s token used for optimistic locking; disclosure has no security impact | system | 2026-05-11 |

*Accepted risks do not resurface in future audit runs.*

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-05-11 | 2 | 2 | 0 | sonnet |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-05-11
