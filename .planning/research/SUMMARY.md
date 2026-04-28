# Project Research Summary

**Project:** SOM-Platform (Smart Operations Management Platform)
**Domain:** Internal Ops Platform User Management
**Milestone:** v1.3 用户管理与注册审批
**Researched:** 2026-04-28
**Confidence:** MEDIUM (based on existing codebase patterns and training knowledge; web verification blocked)

---

## Executive Summary

SOM-Platform v1.3 adds user registration approval workflow, admin user role management, 24-hour sessions, and system announcements to the existing platform. The research confirms this is a data model and business logic change requiring minimal new technology -- the existing JWT+Casbin+GORM stack already supports all requirements. The critical architectural decision is adding a `Status` field to the User model (`pending`/`approved`/`rejected`) instead of relying on boolean `IsActive`, and creating a new Announcement model for system-wide broadcasts.

Key risks identified: (1) JWT security architecture requires proper refresh token handling, not just extending JWT expiry to 24h; (2) Casbin policy cache must be invalidated on every role change; (3) registration must not issue JWT before approval. These security pitfalls are addressable in Phase 1 if caught early.

**Recommended approach:** Extend existing User model with status enum, create Announcement model, add admin-only API endpoints, extend Casbin policies, and implement frontend admin UI. JWT 24h session is a configuration change only -- no code modifications needed if viper is properly bound.

---

## Key Findings

### Recommended Stack

**Summary from STACK.md:** No new backend libraries required for v1.3. The existing technology stack already covers all requirements through configuration changes and model extensions.

**Core technologies:**
- **Gin v1.10.x + appleboy/gin-jwt/v2:** Existing JWT middleware with configurable `MaxRefresh` supports 24h session without code changes
- **GORM v2:** Extend User model with status field, create Announcement model
- **Casbin v2:** Add admin-only policies for approval and announcement endpoints
- **Ant Design v5:** Existing frontend components (Table, Modal, Select, Tag) cover all UI needs
- **MySQL 8.0:** Announcement storage, User status field

**Key configuration change:** `jwt.timeout: 1440` (24h) in config.yaml -- no code change required.

### Expected Features

**Summary from FEATURES.md:** User management features are well-understood internal tool patterns with clear MVP scope.

**Must have (table stakes):**
- **Registration Approval Workflow:** New users register with `pending` status; admin approves before login
- **Pending Registrations Queue:** Admin page listing pending users with Approve/Reject actions
- **Admin User List View:** Enhanced user list with status filter, pagination, role display
- **Role Assignment UI:** Simple dropdown/dialog to assign role to a user
- **24-Hour Session Config:** Change JWT timeout to 24 hours via config
- **Basic Announcements:** Create/list announcements; show banner on dashboard

**Should have (competitive):**
- **Registration Rejection Reason:** Add rejection reason field; show on login page
- **Announcement Pinning:** Pin important announcements to top
- **User Last Login Tracking:** Track and display last login time

**Defer (v2+):**
- Bulk Role Assignment
- User Audit Trail (full)
- Session Activity Log
- Email Integration for notifications

### Architecture Approach

**Summary from ARCHITECTURE.md:** v1.3 integrates seamlessly with the existing stack by extending the User model, creating a new Announcement model, and adding role-based permission policies. The architecture follows the established project patterns: models -> services -> controllers -> routes -> middleware -> frontend.

**Major components:**
1. **models/user.go** -- Add `Status` field (`pending`/`approved`/`rejected`); deprecate `IsActive` usage
2. **models/announcement.go** -- New model: title, content, author, priority, isActive, timestamps
3. **services/auth_service.go** -- Modify: Register sets `Status: pending`; Login checks `Status == approved`
4. **services/user_service.go** -- Extend: Add Approve(), Reject(), ListPending(), ListByStatus()
5. **services/announcement_svc.go** -- New: Announcement CRUD + ListActive
6. **middleware/casbin.go** -- Add admin-only policies for approval and announcement endpoints
7. **frontend/pages/Admin/** -- New pages: UserManagement (approve/reject/assign role), Announcements (CRUD)

**Build order:** Models (Phase 1) -> Services (Phase 2) -> Controllers/Routes (Phase 3) -> Middleware (Phase 4) -> Frontend (Phase 5)

### Critical Pitfalls

**Top 5 from PITFALLS.md (v1.3 specific):**

1. **Pending Users Bypass Authorization (Pitfall 23):** Registration must NOT issue JWT before admin approval. Add `user_status` to JWT claims and check `user.Status == "active"` in auth middleware for all protected endpoints.

2. **Casbin Policy Cache Not Invalidated on Role Change (Pitfall 24):** After role assignment, call `e.InvalidateCache()` then `e.LoadPolicy()`. Wrap role assignment in a service function that always invalidates cache.

3. **Long-Lived JWT Without Refresh Token (Pitfall 25):** 24h JWT without refresh is a security risk. Implement refresh token pattern: short-lived access token (15-30min) + refresh token in httpOnly cookie with Redis storage for revocation.

4. **JWT Stored in localStorage XSS Risk (Pitfall 29):** Store JWT in httpOnly cookie (not localStorage). Use `Secure` and `SameSite` flags.

5. **Race Condition in Multi-Admin Approval (Pitfall 27):** Use database transaction with `SELECT ... FOR UPDATE` for status changes. Check `status = 'pending'` before approving.

---

## Implications for Roadmap

Based on research, suggested phase structure for v1.3:

### Phase 1: Auth Foundation & Data Models
**Rationale:** Must establish User status field and auth middleware behavior before any feature work. Cannot parallelize -- data model precedes all other changes.

**Delivers:**
- User model with `Status` field (`pending`/`approved`/`rejected`)
- Announcement model with title, content, author, priority, isActive
- Database migration
- JWT 24h configuration
- Auth middleware checking `user.Status == "active"` on all protected endpoints
- Casbin cache invalidation on role change

**Addresses:** Pitfalls 23, 24, 25, 29

**Avoids:** Registration issuing JWT before approval

---

### Phase 2: Backend Services & User Management API
**Rationale:** After data models are stable, implement business logic and admin API endpoints.

**Delivers:**
- AuthService: Register sets pending, Login checks approved status
- UserService: Approve(), Reject(), ListPending(), ListByStatus()
- AnnouncementService: Full CRUD + ListActive
- Admin-only API endpoints with proper authorization
- IDOR prevention (validate target user vs current user)
- Transactional status changes with race condition protection
- Audit logging for all user mutations

**Uses:** Stack elements from Phase 1
**Implements:** Pitfall 27 (race condition), Pitfall 26 (IDOR), Pitfall 31 (audit log)

---

### Phase 3: Frontend Integration
**Rationale:** Frontend depends on stable API contracts from Phase 2.

**Delivers:**
- Admin UserManagement page (pending queue, approve/reject, role assignment)
- Admin Announcements page (create/view/edit/delete)
- Login page showing "pending approval" or "rejected" status
- Announcement banner on dashboard
- Pending count badge in admin navigation

**Avoids:** Pitfall 33 (no notification), Pitfall 34 (rejection without reason), Pitfall 35 (pending not visible)

---

### Phase Ordering Rationale

1. **Auth Foundation first:** Security pitfalls (23, 24, 25, 29) must be resolved in foundational layer, not retrofitted
2. **Data models before services:** Model changes drive service interface design
3. **Backend before frontend:** API contracts must be stable before frontend integration
4. **Middleware last on backend:** Casbin policies can be added once all routes are defined

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 1:** JWT refresh token architecture -- current 24h JWT approach is risky; need to decide between simple 24h JWT vs proper refresh token pattern
- **Phase 3:** Frontend notification strategy -- email integration deferred but login page status display needs clarity

Phases with standard patterns (skip research-phase):
- **Phase 2:** User management API -- well-documented, follows existing project patterns
- **Announcement CRUD:** Standard REST patterns already established in project

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | MEDIUM | Based on existing project patterns; no new libraries needed; web verification blocked |
| Features | MEDIUM | Feature set is standard internal tool patterns; competitive analysis based on training knowledge |
| Architecture | HIGH | Verified against existing codebase patterns; build order logical |
| Pitfalls | MEDIUM | Identified from auth security best practices; some patterns require validation in implementation |

**Overall confidence:** MEDIUM

### Gaps to Address

1. **JWT Security Architecture Decision:** Current research recommends refresh token pattern but v1.3 scope may only extend JWT expiry. Need decision: implement proper refresh token now or accept 24h JWT risk with mitigation?

2. **Email Notification:** Not in v1.3 scope but user notification on approval/rejection affects UX. Need clarification: show status on login only, or implement basic email?

3. **Rejection Reason Storage:** API accepts rejection reason but no storage mechanism. Future: add `rejection_reason` field to User model.

4. **Audit Trail:** All user mutations should be logged for compliance. Currently deferred to v1.3.x but affects Phase 2 implementation decisions.

---

## Sources

### Primary (HIGH confidence)
- Existing `models/user.go` -- User model structure verified in codebase
- Existing `services/auth_service.go` -- Auth service pattern verified
- Existing `middleware/jwt.go` -- JWT middleware with configurable timeout verified
- Existing `middleware/casbin.go` -- RBAC policy pattern verified

### Secondary (MEDIUM confidence)
- STACK.md -- Technology recommendations based on existing project dependencies
- FEATURES.md -- Feature landscape based on internal tool best practices
- ARCHITECTURE.md -- Component design based on existing project conventions
- PITFALLS.md -- Pitfalls identified from auth security literature (OWASP, JWT best practices)

### Tertiary (LOW confidence)
- Competitor feature analysis -- Based on training knowledge, not verified against actual products
- Email notification patterns -- Deferred feature, not implemented in current scope

---

*Research completed: 2026-04-28*
*Ready for roadmap: yes*
