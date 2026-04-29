# Requirements: SOM-Platform v1.4

**Defined:** 2026-04-29
**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题

## v1 Requirements

### User List (USER-LIST)

- [ ] **USER-LIST-01**: User can view all users in a paginated list (not just pending users)
- [ ] **USER-LIST-02**: User can filter users by status tabs: All / Pending / Approved / Rejected

### User Status Display (USER-STATUS)

- [x] **USER-STATUS-01**: Each user row displays a color-coded status badge (approved=green Tag, rejected=red Tag, pending=yellow/gold Tag)

### Role Assignment (ROLE-ASSIGN)

- [x] **ROLE-ASSIGN-01**: Each user row has an "Authorize Role" action button that opens a role assignment modal
- [x] **ROLE-ASSIGN-02**: Role assignment modal displays a role Select dropdown (populated from GET /roles), pre-selects current role, and confirms assignment via API

### Approval History (APPROVAL-HIST)

- [x] **APPROVAL-HIST-01**: Admin can view a user's approval history records (action/admin/time/reason) via a side Drawer
- [ ] **APPROVAL-HIST-02**: Approval records are preserved and never deleted when status changes

## v2 Requirements

### Notifications

- **EMAIL-01**: User receives email notification after admin approves or rejects their registration
- **EMAIL-02**: Admin receives email notification when a new user registers (pending approval)

### Audit

- **AUDIT-01**: All user management actions (role changes, approvals, rejections) are logged in an audit trail

### Batch Operations

- **BULK-01**: Admin can assign roles to multiple users in bulk

### Authentication

- **LDAP-01**: LDAP authentication integration for enterprise directory sync

## Out of Scope

| Feature | Reason |
|---------|--------|
| User deletion | v1.4 focus is UI improvements, not user lifecycle management |
| Real-time SSE status updates | Defer to v2 — current polling approach sufficient for MVP |
| Batch role assignment | BULK-01 deferred; single-user role assignment is MVP |
| LDAP sync | LDAP-01 deferred; local auth sufficient for v1.4 |
| Email notifications | EMAIL-01/02 deferred; not blocking v1.4 UI work |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| USER-LIST-01 | Phase 17 | Pending |
| USER-LIST-02 | Phase 17 | Pending |
| USER-STATUS-01 | Phase 16 | Complete |
| ROLE-ASSIGN-01 | Phase 16 | Complete |
| ROLE-ASSIGN-02 | Phase 15, 16 | Complete |
| APPROVAL-HIST-01 | Phase 15, 16 | Complete |
| APPROVAL-HIST-02 | Phase 17 | Pending |

**Coverage:**
- v1 requirements: 7 total
- Mapped to phases: 7/7 ✓
- Unmapped: 0 ✓

---
*Requirements defined: 2026-04-29*
