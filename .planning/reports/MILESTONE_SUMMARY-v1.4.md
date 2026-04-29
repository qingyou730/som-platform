# Milestone v1.4 — Project Summary

**Generated:** 2026-04-29
**Purpose:** Team onboarding and project review

---

## 1. Project Overview

**SOM-Platform** is a company-wide operations automation unified portal integrating monitoring, CI/CD, automated operations, and approval workflows into a single dashboard. Target users are development and operations teams at medium-sized companies (50-200 people), deployed on Kubernetes.

**v1.4 Goal:** 完善用户管理界面，增加角色授权功能和审批历史保留 — improve the user management UI with role authorization and approval history retention.

**v1.4 delivered:**
- Backend API extensions: role list query and approval history query
- Frontend hooks and reusable UI components (role assignment modal, status badge, approval history drawer)
- Full user list page with tab-based status filtering, pagination, role assignment, and approval history viewing

---

## 2. Architecture & Technical Decisions

Key decisions made during v1.4:

- **D-17:** `GET /roles` supports `isActive` filter — `GET /roles?isActive=true` returns only non-deleted roles. Rationale: support future soft-delete/disabling of roles.

- **D-18:** `GET /users/:id/approval-records` uses GORM `Preload("Admin")` to include admin info in response. Rationale: frontend needs to display admin username.

- **D-19:** Authorization check in approval history endpoint — regular users view own records only, admins view any. Rationale: users should see their own history, admins audit all records.

- **D-24:** `useRoles` uses `staleTime: Infinity` — roles rarely change, permanent caching. Rationale: avoid unnecessary API calls.

- **D-25:** `useUsers` uses `staleTime: 1min` — users list may change. Rationale: balance performance and freshness.

- **D-26:** `useApprovalHistory` uses `staleTime: 30s` and `enabled: !!userId` guard. Rationale: approval records are moderate-frequency data.

- **D-27:** `StatusBadge` uses Tailwind color classes: pending=yellow, approved=green, rejected=red. Rationale: consistent with阿里云 console style.

- **D-28:** `RoleAssignmentModal` pre-selects current role via `form.setFieldsValue({ roleId: user.roleId })`. Rationale: user can see what the current role is before changing.

- **D-29:** `ApprovalHistoryDrawer` uses Drawer + Timeline for approval records. Rationale: drawer doesn't block the user list, timeline shows chronological flow.

- **D-30:** `useAssignRole` invalidates both `['users']` and `['pending-users']` (not `['roles']`). Rationale: exact refresh of relevant data only.

- **D-31~D-34:** Two menu entries preserved: "用户审批" at `/operations/pending-users` (redirects) and "用户管理" at `/operations/users` (new full page). Rationale: preserve existing workflow while adding new capability.

---

## 3. Phases Delivered

| Phase | Name | Status | One-Liner |
|-------|------|--------|-----------|
| 15 | Backend API Extension | Complete | GET /roles and GET /users/:id/approval-records APIs with admin preload and RBAC |
| 16 | Frontend Hooks & Components | Complete | useRoles + useUsers + useApprovalHistory + useAssignRole hooks; UserStatusBadge + RoleAssignmentModal + ApprovalHistoryDrawer components |
| 17 | User List Page & Routes | Complete | UsersPage with tabs (All/Pending/Approved/Rejected), integrated modals, redirect for legacy path |

---

## 4. Requirements Coverage

All v1.4 requirements satisfied:

- ✅ **USER-LIST-01:** View all users in paginated list (not just pending users)
- ✅ **USER-LIST-02:** Filter users by status tabs: All / Pending / Approved / Rejected
- ✅ **USER-STATUS-01:** Color-coded status badges (yellow/green/red)
- ✅ **ROLE-ASSIGN-01:** Authorize Role action button on each user row
- ✅ **ROLE-ASSIGN-02:** Role assignment modal with dropdown, pre-selects current role
- ✅ **APPROVAL-HIST-01:** View any user's approval history via side Drawer
- ✅ **APPROVAL-HIST-02:** Approval records preserved on status change (never deleted)

**Verification:** 17/17 must-haves verified across all 3 phases. Zero gaps.

---

## 5. Key Decisions Log

| ID | Decision | Phase | Rationale |
|----|----------|-------|-----------|
| D-17 | GET /roles supports isActive filter | 15 | Future-proof for role soft-delete |
| D-18 | Approval records preload admin info | 15 | Frontend needs admin username display |
| D-19 | Regular users see own records, admins see all | 15 | Privacy + audit capability |
| D-20 | useUsers({ status, page, pageSize }) options object | 16 | Clear, extensible API |
| D-24 | useRoles staleTime: Infinity | 16 | Roles rarely change |
| D-25 | useUsers staleTime: 1min | 16 | Balance freshness and performance |
| D-26 | useApprovalHistory staleTime: 30s + enabled guard | 16 | Moderate-frequency data, prevent null queries |
| D-27 | StatusBadge Tailwind color classes | 16 | 阿里云 style consistency |
| D-28 | Modal pre-selects current role | 16 | Shows current state before change |
| D-29 | Drawer + Timeline for approval history | 16 | Non-blocking, chronological |
| D-30 | Invalidate users + pending-users, not roles | 16 | Exact refresh |
| D-31 | Two menu entries: 用户管理 + 用户审批 | 17 | Preserve existing workflow |
| D-32 | PendingUsersPage redirects to UsersPage | 17 | Maintain legacy path usability |
| D-33 | Default tab = All | 17 | Complete visibility by default |

---

## 6. Tech Debt & Deferred Items

**No gaps found in v1.4.** All phases verified with zero must-have failures.

**Deferred to future milestones:**
- EMAIL-01: Send email notification on approval/rejection
- AUDIT-01: Complete user action audit log
- LDAP-01: LDAP authentication integration
- BULK-01: Bulk role assignment
- Role CRUD API (create/edit/delete roles)

**Prior tech debt (v1.3, not addressed in v1.4):**
- Announcement admin routes missing from Casbin policies (inline middleware only)
- useAnnouncementsAdmin.ts unused import (TS6133, minor)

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
- `frontend/src/pages/Operations/` — User management pages
- `frontend/src/components/` — Reusable UI components
- `frontend/src/hooks/` — TanStack Query data hooks

**Tests:**
```bash
# Backend
cd backend && go test ./...

# Frontend
cd frontend && npm test
```

**Where to look first:**
- `frontend/src/pages/Operations/UsersPage.tsx` — New user list page (Phase 17)
- `frontend/src/components/RoleAssignmentModal.tsx` — Role assignment flow
- `backend/services/user_service.go` — User and role business logic

---

## Stats

- **Timeline:** 2026-04-29 (single day)
- **Phases:** 3/3 complete
- **Plans:** 5/5 complete (15-01, 16-01, 16-02, 16-03, 17-01)
- **Commits:** ~33 feature/docs commits for v1.4
- **Files changed:** 11 files (+340 insertions, -88 deletions)
- **Contributors:** 陈军翰 (single contributor this milestone)

**Files created/modified:**
- Backend: `services/user_service.go`, `controllers/user_controller.go`, `routes/user.go`, `models/user_approval.go`
- Frontend hooks: `useRoles.ts`, `useUsers.ts`, `useApprovalHistory.ts`, `useAssignRole.ts`
- Frontend components: `UserStatusBadge.tsx`, `RoleAssignmentModal.tsx`, `ApprovalHistoryDrawer.tsx`
- Frontend pages: `UsersPage.tsx`, `PendingUsersPage.tsx`
- Routes/layout: `App.tsx`, `MainLayout.tsx`
