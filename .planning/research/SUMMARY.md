# Project Research Summary

**Project:** SOM-Platform v1.4 - User Management UI Improvements
**Domain:** Admin Dashboard - User Management Module
**Researched:** 2026-04-29
**Confidence:** MEDIUM

## Executive Summary

v1.4 adds four UI improvements to the existing user management module: full user list display (all statuses), color-coded status badges, role assignment dialog, and approval history view. The backend already has most capabilities (UserService with status filter, AssignRoleWithCacheInvalidation, UserApprovalRecord model), requiring only two new API endpoints. Frontend uses existing stack patterns (Ant Design v5 Table/Modal/Drawer, TanStack Query v5).

The recommended approach prioritizes **backend API first**, as two critical endpoints are missing (GET /roles, GET /users/:id/approval-records). Frontend implementation then builds hooks, reusable components, and finally the page. The primary risk is expanding PendingUsersPage in place (Pitfall 36) — the solution is creating a separate UsersPage component rather than modifying the existing approval workflow page.

Key pitfalls to avoid: missing approval history API (Pitfall 38), missing role list API (Pitfall 40), role assignment modal race condition (Pitfall 37), and Casbin cache not invalidated after role change (Pitfall 39).

---

## Key Findings

### Recommended Stack

v1.4 requires **minimal additions** to existing project stack. All UI requirements are met by Ant Design v5 components already in package.json.

**Core technologies:**
- **Ant Design v5** — Status badges (Tag), role assignment (Modal+Form+Select), approval history (Drawer+Timeline) — already in project
- **TanStack Query v5** — Data fetching with `useQuery`/`useMutation` patterns — already in project
- **Gin v1.10.x** — New backend endpoints — already in project
- **GORM v2** — Association preload for User+Role, UserApprovalRecord queries — already in project

**New endpoints required:**
| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/roles` | GET | List all roles for dropdown |
| `/users/:id/approval-records` | GET | Get user's approval history |

**New frontend hooks required:**
- `useRoles()` — Fetch role list
- `useUsers(status)` — Extended from usePendingUsers, supports status filter
- `useApprovalHistory(userId)` — Fetch approval records

### Expected Features

**Must have (table stakes):**
- Full user list with pagination and status filter tabs
- Color-coded status badges (approved=green, rejected=red, pending=gold)
- Role assignment dialog with role dropdown and confirmation
- Approval history display via drawer showing action/actor/time/reason

**Should have (competitive):**
- Real-time status update via SSE — **defer to v2**
- Batch role assignment — **defer to v2 (BULK-01)**
- Role change audit log — **defer to v2**

**Defer (v2+):**
- LDAP sync integration (LDAP-01 pending)
- Email notifications on approval/rejection
- User deletion capability

**MVP implementation priority:**
1. Status Badges — simplest, highest visual impact, uses existing API
2. Full User List — core requirement, uses existing filtered endpoint
3. Role Assignment Dialog — requires GET /roles endpoint
4. Approval History — requires GET /users/:id/approval-records endpoint

### Architecture Approach

v1.4 extends the existing v1.3 user registration approval architecture. The `UserApprovalRecord` model exists and is created during approve/reject actions, but no query API exists. `UserService.List()` supports status filtering. `AssignRoleWithCacheInvalidation()` handles role assignment with Casbin cache invalidation.

**Major components:**
1. **Backend API Layer** — Two new endpoints (roles list, approval history) + existing user management endpoints
2. **Service Layer** — `UserService`, `RoleService`, `CasbinService` (unchanged except new list methods)
3. **Frontend Hooks** — `useUsers`, `useRoles`, `useApprovalHistory` following TanStack Query v5 patterns
4. **UI Components** — `StatusBadge`, `RoleAssignmentModal`, `ApprovalHistoryDrawer` as reusable components
5. **Page Component** — `UsersPage` (new, not repurposed PendingUsersPage)

### Critical Pitfalls

1. **Expanding PendingUsersPage breaks existing workflow (Pitfall 36)** — Clicking "Approve" on non-pending users causes API errors. **Prevention:** Create new `UsersPage.tsx` component, keep `PendingUsersPage.tsx` unchanged.

2. **Role assignment modal race condition (Pitfall 37)** — Storing only `userId` in state causes wrong user data on rapid clicks. **Prevention:** Pass full user object `user={rowData}` to modal, not just ID.

3. **Approval history endpoint missing (Pitfall 38)** — Model exists but no query API. **Prevention:** Backend API first, frontend cannot build without this endpoint.

4. **Casbin cache not invalidated after role assignment (Pitfall 39)** — User retains old permissions. **Prevention:** Verify `POST /users/assign-role` calls `AssignRoleWithCacheInvalidation()` (not plain `AssignRole`).

5. **Missing role list API (Pitfall 40)** — Modal has no roles to display. **Prevention:** Add `GET /roles` endpoint before frontend modal work.

---

## Implications for Roadmap

Based on research, suggested phase structure follows **backend-first** approach to avoid frontend blocking on missing APIs.

### Phase 1: Backend API Extension
**Rationale:** Frontend cannot start without two critical endpoints (GET /roles, GET /users/:id/approval-records). Building backend first enables parallel frontend development.

**Delivers:**
- `GET /roles` endpoint returning `[{ id, name, description }]`
- `GET /users/:id/approval-records` endpoint returning paginated approval history with admin name JOIN

**Avoids:** Pitfall 38 (missing approval history API), Pitfall 40 (missing role list API)

### Phase 2: Frontend Hooks
**Rationale:** Hooks are the bridge between API and components. Need these ready before UI component development.

**Delivers:**
- `useRoles()` hook with `staleTime: Infinity` cache strategy
- `useUsers(status)` extending usePendingUsers with status filter
- `useApprovalHistory(userId)` hook
- `useAssignRole()` mutation with query invalidation

**Avoids:** Pitfall 41 (pagination state collision by using distinct query keys)

### Phase 3: UI Components
**Rationale:** Reusable components can be developed in parallel and tested independently.

**Delivers:**
- `StatusBadge.tsx` — color-coded status tag (green/red/gold)
- `RoleAssignmentModal.tsx` — modal with Select, loading state, passes full user object
- `ApprovalHistoryDrawer.tsx` — Timeline-based history display

**Avoids:** Pitfall 37 (race condition by passing full user object), Pitfall 43 (no loading state by connecting `isPending` to button loading)

### Phase 4: User List Page
**Rationale:** Main page that integrates all components. Must be new component, not modified PendingUsersPage.

**Delivers:**
- `UsersPage.tsx` — Table with columns: Email, Username, Role, Status (badge), CreatedAt, Actions
- Status filter tabs: All / Pending / Approved / Rejected
- Expandable row or Drawer for approval history
- "Authorize Role" button in actions column

**Avoids:** Pitfall 36 (existing approval workflow preserved)

### Phase 5: Routes and Menu Integration
**Rationale:** Final integration to make the feature accessible.

**Delivers:**
- `App.tsx` route configuration for `/operations/users`
- `MainLayout.tsx` menu item addition
- Verify Casbin policy for `assign-role` endpoint is admin-only

**Avoids:** Pitfall 44 (missing authorization check), Pitfall 47 (no menu entry)

### Phase Ordering Rationale

- **Backend first:** Frontend development blocked by missing APIs. Two endpoints must exist before UI work starts.
- **Hooks second:** Clean API contract needed before component development. Hooks also enable parallel frontend/backend development.
- **Components third:** Reusable, testable in isolation. Can mock API calls.
- **Page fourth:** Integration of components. Can use mocked hooks initially.
- **Routes last:** Feature complete, just need entry point.

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1 (Backend):** Standard CRUD patterns, but verify Casbin policy for new endpoints

Phases with standard patterns (skip research-phase):
- **Phase 2 (Hooks):** TanStack Query patterns well-established in project
- **Phase 3 (Components):** Ant Design patterns documented and verified
- **Phase 4 (Page):** Table + filter tabs pattern exists in codebase
- **Phase 5 (Routes):** Simple routing, no research needed

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All requirements met by existing stack; no new libraries |
| Features | MEDIUM | Based on established Ant Design patterns + codebase analysis; web verification unavailable at research time |
| Architecture | HIGH | Verified against existing codebase patterns; UserService and models already exist |
| Pitfalls | MEDIUM | Based on codebase analysis and general best practices; web search unavailable |

**Overall confidence:** MEDIUM

### Gaps to Address

- **Approval history pagination:** Not specified if pagination required. User lifecycle has limited approvals; consider showing last 10 by default.
- **Notification system:** Approval/rejection email notifications not in v1.4 scope but will be needed for complete UX.
- **Menu entry point:** Navigation structure needs clarification — separate "User Management" menu item or tab within existing "Pending Users"?

---

## Sources

### Primary (HIGH confidence)
- `models/user_approval.go` — UserApprovalRecord data model
- `models/user.go` — User and UserStatus enum
- `services/user_service.go` — List(), AssignRoleWithCacheInvalidation() methods
- `routes/user.go` — Existing endpoint patterns
- `frontend/src/pages/Operations/PendingUsersPage.tsx` — Existing UI patterns
- `frontend/src/hooks/usePendingUsers.ts` — Existing hook patterns

### Secondary (MEDIUM confidence)
- Ant Design v5 documentation — Table, Modal, Drawer, Tag, Timeline component APIs
- TanStack Query v5 documentation — useQuery, useMutation patterns
- Existing project patterns verified via codebase analysis

### Tertiary (LOW confidence)
- External web search unavailable; findings based on established patterns and codebase analysis

---

*Research completed: 2026-04-29*
*Ready for roadmap: yes*
