# Feature Research: User Management & Registration Approval

**Domain:** Internal Ops Platform User Management (SOM-Platform v1.3)
**Researched:** 2026-04-28
**Confidence:** MEDIUM (based on training knowledge and codebase analysis; web verification blocked)

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist. Missing these = product feels incomplete.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Registration Approval Workflow** | Internal tools require admin oversight of new users; prevents unauthorized access | MEDIUM | New users get `pending` status; admin approves before login. Existing `IsActive` field in User model can be repurposed. |
| **Admin User List View** | Admins need to see all users, filter by role/status, manage accounts | LOW | Existing `/users` endpoint exists; needs pagination, filtering by status/role |
| **Role Assignment Interface** | Assign/change user roles (viewer, operator, admin) | LOW | Existing `/users/assign-role` endpoint; needs admin UI |
| **24-Hour Session** | Ops teams don't want to re-login every 15 minutes; 24h is industry standard for internal tools | LOW | Config change: `JWT.Timeout` from minutes to 1440 (24h); no code changes needed if using viper |
| **System Announcements Banner** | Admin needs to broadcast important messages (maintenance, new features) | LOW | Simple announcement model + list/create API + banner UI component |
| **User Status Indication** | Show if user is active/pending/disabled in admin view | LOW | Add status field visualization; integrate with user list |

### Differentiators (Competitive Advantage)

Features that set the product apart. Not required, but valuable.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Pending Registrations Queue** | Dedicated admin view showing only pending users with approve/reject actions | LOW | Single admin endpoint + UI page; high value for admin UX |
| **Registration Rejection with Reason** | When rejecting, admin provides reason shown to user (via email or shown on login page) | MEDIUM | Adds rejection reason field; email integration or login page notice |
| **Bulk Role Assignment** | Assign same role to multiple users at once | MEDIUM | Batch update API; checkbox selection in UI |
| **Session Activity Log** | Show user's last login time, active sessions | MEDIUM | New `last_login` field; optional active session tracking |
| **Announcement Pinning** | Pin important announcements to top; auto-dismiss after date | LOW | Add `pinned`, `expires_at` fields; frontend sort logic |
| **User Audit Trail** | Track role changes, approval actions for compliance | MEDIUM | Leverage existing `audit_log` model |

### Anti-Features (Commonly Requested, Often Problematic)

Features that seem good but create problems.

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| **Self-Service Role Request** | Users want to request higher roles | Adds approval complexity; role escalation attacks | Admin-initiated only; keep v1 simple |
| **Mandatory Password Rotation** | Security compliance | Causes support burden; users forget new passwords | Recommend (not enforce) via announcement |
| **Multiple Active Sessions** | Users on multiple devices | Session management complexity; security risk | Single session per user (kill old on new login) |
| **Email Notification on Registration** | Admin wants instant notification | Email/SMTP integration overhead | Admin checks pending queue manually; low overhead |
| **User Profile Self-Editing** | Users want to change their email/username | Email verification complexity | Defer; v1 admin-only |

## Feature Dependencies

```
[Registration Approval]
    └──requires──> [User Status Field] (existing IsActive can track pending/active)
    └──requires──> [Admin Role Check] (only admin can approve)
    └──enhances──> [Pending Registrations Queue]

[Role Assignment]
    └──requires──> [Existing Casbin RBAC] (already implemented)
    └──requires──> [Admin User List View]
    └──enhances──> [Bulk Role Assignment]

[24-Hour Session]
    └──requires──> [JWT Config Change] (no code changes if viper)
    └──conflicts──> [Multiple Active Sessions] (choose one: single session is simpler)

[System Announcements]
    └──independent──> [Can launch standalone]
    └──enhances──> [Announcement Pinning]
    └──enhances──> [User Audit Trail] (optional integration)
```

### Dependency Notes

- **Registration Approval uses existing `IsActive` field:** Current model has `IsActive=true` on registration; change to `IsActive=false` (pending) and add approval to set true
- **Role Assignment already exists:** Backend `/users/assign-role` endpoint exists; needs admin UI
- **JWT Config is just configuration:** No code changes if `viper` binding is correct; set `timeout: 1440` in config
- **Announcements are independent:** Can be built without any other features; good first task

## MVP Definition

### Launch With (v1.3)

Minimum viable product -- what's needed to validate the concept.

- [ ] **Registration Approval Workflow** -- Register creates pending user; admin approves via API; user can login after approval
- [ ] **Pending Registrations Queue** -- Admin page listing pending users with Approve/Reject buttons
- [ ] **Admin User List View** -- Enhanced user list with status filter, pagination, role display
- [ ] **Role Assignment UI** -- Simple dropdown/dialog to assign role to a user
- [ ] **24-Hour Session Config** -- Change JWT timeout to 24 hours via config
- [ ] **Basic Announcements** -- Create/list announcements; show banner on dashboard

### Add After Validation (v1.3.x)

Features to add once core is working.

- [ ] **Registration Rejection Reason** -- Add rejection reason field; show on login page
- [ ] **Announcement Pinning** -- Pin important announcements; auto-expire
- [ ] **User Last Login Tracking** -- Track and display last login time

### Future Consideration (v2+)

Features to defer until product-market fit is established.

- [ ] **Bulk Role Assignment** -- Batch operations for multiple users
- [ ] **User Audit Trail** -- Full audit log of role changes, approvals
- [ ] **Session Activity Log** -- Track active sessions, last activity
- [ ] **Email Integration** -- Send approval/rejection notifications

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Registration Approval Workflow | HIGH | MEDIUM | P1 |
| Pending Registrations Queue | HIGH | LOW | P1 |
| Admin User List View (enhanced) | HIGH | LOW | P1 |
| Role Assignment UI | HIGH | LOW | P1 |
| 24-Hour Session Config | MEDIUM | LOW | P1 |
| Basic Announcements | MEDIUM | LOW | P2 |
| Registration Rejection Reason | MEDIUM | MEDIUM | P2 |
| Announcement Pinning | LOW | LOW | P2 |
| User Last Login Tracking | LOW | LOW | P3 |
| Bulk Role Assignment | LOW | MEDIUM | P3 |
| User Audit Trail | MEDIUM | MEDIUM | P3 |

**Priority key:**
- P1: Must have for launch (Table Stakes)
- P2: Should have, add when possible (Enhanced Table Stakes)
- P3: Nice to have, future consideration (Differentiators)

## Competitor Feature Analysis

| Feature | 阿里云控制台 | Rancher | 自研内部工具 (典型) | SOM-Platform v1.3 |
|---------|-------------|---------|-------------------|-------------------|
| Registration approval | NO (RAM has approval) | Optional | Often NO | YES |
| Admin user list | YES | YES | Sometimes | YES (enhanced) |
| Role assignment | YES | YES | YES | YES |
| 24h session | YES (configurable) | YES | Varies (often too short) | YES (config) |
| Announcements | YES (system notifications) | YES | Rare | YES |
| Pending queue | NO | Optional | Rare | YES |

**Competitive Gap Analysis:**
- **阿里云控制台** -- Consumer-grade UX; RAM approval is complex; announcements are intrusive
- **Rancher** -- Full-featured but complex; approval workflow is optional
- **自研内部工具** -- Often lacks approval workflow; session timeout too short

**SOM-Platform Opportunity:**
- Simple, clear approval workflow for ops team
- Unified announcement banner (not intrusive popups)
- 24h session reduces friction for busy ops teams

## Existing Code Analysis

### Current State (from codebase)

**User Model** (`models/user.go`):
```go
type User struct {
    ID        uint
    Email     string
    Username  string
    Password  string
    RoleID    uint
    Role      Role
    IsActive  bool        // Currently set to true on register
    CreatedAt time.Time
    UpdatedAt time.Time
}
```

**Registration** (`services/auth_service.go`):
```go
func (s *AuthService) Register(email, username, password string) (*models.User, error) {
    user := &models.User{Email: email, Username: username, IsActive: true}  // Immediate activation
    // ... assigns default viewer role
}
```

**Login** (`services/auth_service.go`):
```go
func (p *LocalProvider) Authenticate(email, password string) (*models.User, error) {
    // ... checks IsActive
    if !user.IsActive {
        return nil, errors.New("user is disabled")
    }
}
```

**JWT Config** (`config/config.go`):
```go
type JWTConfig struct {
    Secret     string
    Timeout    int    // minutes
    MaxRefresh int    // hours
}
```

### Required Changes for v1.3

1. **Registration Approval**: Change `IsActive: true` to `IsActive: false` on Register; add admin approval endpoint to set true
2. **JWT Timeout**: Change config from ~15min to 1440 (24h)
3. **User List Enhanced**: Add status filter, pagination improvements
4. **New Announcement Model**: Create `Announcement` model with title, content, pinned, expires_at, created_by

## Sources

- [Auth0 User Management](https://auth0.com/docs/manage-users/user-management) -- UNVERIFIED (fetch blocked)
- [Okta User Lifecycle Management](https://developer.okta.com/docs/concepts/lifecycle-intro/) -- UNVERIFIED
- [Gin-JWT Middleware](https://github.com/appleboy/gin-jwt) -- Known; existing project dependency
- [Ant Design Table](https://ant.design/components/table/) -- Known; used in existing frontend

**Note:** Web search verification blocked; research based on training knowledge and codebase analysis. Confidence MEDIUM. Recommend verification with auth provider documentation before implementation.

---
*Feature research for: User Management & Registration Approval v1.3*
*Researched: 2026-04-28*
