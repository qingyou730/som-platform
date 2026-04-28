# Architecture Research: v1.3 User Management & Registration Approval

**Domain:** User Authentication & Administration
**Project:** SOM-Platform (Smart Operations Management Platform)
**Milestone:** v1.3 用户管理与注册审批
**Researched:** 2026-04-28
**Confidence:** HIGH (based on existing codebase analysis; patterns verified against current implementation)

---

## Executive Summary

v1.3 adds user registration approval workflow, admin user role management, 24-hour sessions, and system announcements to the existing SOM-Platform. The architecture integrates seamlessly with the existing JWT+Casbin+GORM stack by extending the User model with approval status, creating a new Announcement model, and adding role-based permission policies for admin-only approval actions.

**Key architectural decisions:**
1. Add `status` field to User model (`pending`, `approved`, `rejected`) instead of boolean `isActive` alone
2. New `Announcement` model for system-wide announcements with admin CRUD
3. JWT timeout configurable to 24h via config, no code changes required
4. Existing Casbin RBAC extended with admin-only policies for approval endpoints

---

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                           Frontend (React)                          │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐             │
│  │ LoginPage    │  │ AdminUserPg  │  │AnnouncePage │             │
│  │ (pending     │  │ (approve/    │  │ (view/create│             │
│  │  blocked)    │  │  assign role)│  │  announce)  │             │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘             │
├─────────┴──────────────────┴──────────────────┴─────────────────────┤
│                         API Layer (Gin)                              │
├─────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │              AuthController + UserController                  │   │
│  │  - Register (pending)  - ApproveUser  - ListAnnouncements   │   │
│  │  - Login (check status) - RejectUser  - CreateAnnouncement  │   │
│  │  - AssignRole          - ListUsers   - UpdateAnnouncement  │   │
│  └──────────────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────┤
│                       Service Layer                                  │
├──────────────────────┬──────────────────────┬────────────────────────┤
│   AuthService       │   UserService       │  AnnouncementService  │
│  - Register (pending)│  - Approve/Reject   │  - CRUD operations    │
│  - Login (status chk)│  - List (with filter)│  - ListActive        │
│  - 24h JWT config    │  - AssignRole       │                       │
└──────────────────────┴──────────────────────┴────────────────────────┘
        │                      │                      │
├───────┴──────────────────────┴──────────────────────┴────────────────┤
│                        Model Layer                                   │
├─────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐     │
│  │ User            │  │ Announcement    │  │ Role            │     │
│  │ (extend status) │  │ (new)           │  │ (existing)      │     │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘     │
└─────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| `models.User` | Extended with `status` field | GORM model modification |
| `models.Announcement` | System announcements | New MySQL model |
| `services.AuthService` | Registration (pending), Login (status check) | Modify existing |
| `services.UserService` | Approve/reject, list with filters | Extend existing |
| `services.AnnouncementService` | Announcement CRUD | New service |
| `controllers.AuthController` | Register/Login handlers | Modify existing |
| `controllers.UserController` | Admin user management | Extend existing |
| `controllers.AnnouncementController` | Announcement CRUD | New controller |
| `routes/announcement.go` | Announcement routes | New file |
| `middleware/casbin.go` | Admin-only policies | Extend existing |
| `config/config.go` | JWT 24h timeout | No change needed |

---

## Recommended Project Structure

```
som-platform/
├── models/
│   ├── user.go               # Add status field: pending/approved/rejected
│   ├── announcement.go       # NEW: Announcement model
│   └── init.go               # AutoMigrate Announcement{}
├── services/
│   ├── auth_service.go       # Modify: Register sets status=pending
│   ├── user_service.go       # Extend: Approve/Reject/ListPending/ListByStatus
│   └── announcement_svc.go   # NEW: Announcement CRUD service
├── controllers/
│   ├── auth_controller.go    # Modify: Register returns pending status
│   ├── user_controller.go    # Extend: Approve/Reject handlers
│   └── announcement_ctrl.go  # NEW: Announcement HTTP handlers
├── routes/
│   ├── auth.go               # No changes needed
│   ├── user.go               # Extend: Add approve/reject routes
│   ├── announcement.go       # NEW: Announcement route registration
│   └── router.go             # Add announcement routes
└── middleware/
    └── casbin.go             # Add admin-only policies for approval

frontend/src/
├── pages/
│   ├── Login/                # Modify: Show "pending approval" message
│   ├── Register/             # No logic change
│   └── Admin/
│       ├── UserManagement/   # NEW: List users, approve/reject, assign role
│       └── Announcements/     # NEW: Create/view announcements
├── api/
│   ├── auth.ts               # No changes
│   ├── users.ts              # Extend: approve/reject endpoints
│   └── announcements.ts      # NEW: Announcement API client
└── stores/
    └── authStore.ts          # Update: Handle pending status
```

---

## New Components vs Modified Components

### New Components (v1.3)

| Component | File | Purpose |
|-----------|------|---------|
| Announcement model | `models/announcement.go` | Title, content, author, publish_time, is_active |
| AnnouncementService | `services/announcement_svc.go` | CRUD + ListActive |
| AnnouncementController | `controllers/announcement_ctrl.go` | HTTP handlers |
| Announcement routes | `routes/announcement.go` | Route registration |
| Frontend API | `frontend/src/api/announcements.ts` | API client |
| Frontend pages | `frontend/src/pages/Admin/Announcements/*` | Admin UI |
| Frontend store | Extend `authStore` or new `announcementStore` | State management |

### Modified Components (v1.3)

| Component | Change |
|-----------|--------|
| `models/user.go` | Add `Status string` field: `pending`, `approved`, `rejected`; rename `IsActive` usage to `Status` |
| `models/init.go` | Add `AutoMigrate(&Announcement{})` |
| `services/auth_service.go` | Register() sets `Status: "pending"`, Login() checks `Status == "approved"` |
| `services/user_service.go` | Add Approve(), Reject(), ListPending(), ListByStatus() |
| `controllers/auth_controller.go` | Register() returns status; Login() handles pending rejection |
| `controllers/user_controller.go` | Add Approve(), Reject() handlers |
| `routes/user.go` | Add `POST /users/approve`, `POST /users/reject`, `GET /users/pending` |
| `middleware/casbin.go` | Add policies for announcement management (admin only) |
| `routes/router.go` | Add `RegisterAnnouncementRoutes(v1, announcementCtrl, jwtMiddleware, casbinSvc)` |
| `frontend/pages/Login/` | Show "account pending approval" message when login fails with pending status |

---

## Data Models

### Modified: User Model

```go
// models/user.go
type User struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Email     string         `gorm:"type:varchar(255);uniqueIndex;not null" json:"email"`
    Username  string         `gorm:"type:varchar(100);not null" json:"username"`
    Password  string         `gorm:"type:varchar(255);not null" json:"-"`
    RoleID    uint           `gorm:"index" json:"roleId"`
    Role      Role           `gorm:"foreignKey:RoleID" json:"role"`
    Status    string         `gorm:"type:varchar(20);default:'pending'" json:"status"` // NEW: pending/approved/rejected
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// Constants
const (
    UserStatusPending   = "pending"
    UserStatusApproved  = "approved"
    UserStatusRejected  = "rejected"
)
```

### New: Announcement Model

```go
// models/announcement.go
package models

import (
    "time"

    "gorm.io/gorm"
)

type Announcement struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Title     string         `gorm:"type:varchar(255);not null" json:"title"`
    Content   string         `gorm:"type:text;not null" json:"content"`
    AuthorID  uint           `gorm:"index" json:"authorId"`
    Author    User           `gorm:"foreignKey:AuthorID" json:"author"`
    IsActive  bool           `gorm:"default:true" json:"isActive"` // Soft hide vs delete
    Priority  int            `gorm:"default:0" json:"priority"`   // Higher = more important
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
```

---

## API Design

### Authentication

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `POST` | `/api/v1/auth/register` | Register (status=pending) | None |
| `POST` | `/api/v1/auth/login` | Login (checks status) | None |
| `GET` | `/api/v1/auth/me` | Get current user | JWT |

**Registration Request/Response:**
```json
// POST /api/v1/auth/register
// Request:
{ "email": "...", "username": "...", "password": "..." }

// Response (201):
{
  "code": 201,
  "message": "registration pending approval",
  "data": { "user": { "id": 1, "email": "...", "status": "pending" } }
}
```

**Login Response (Pending User):**
```json
// POST /api/v1/auth/login
// Response (401):
{
  "code": 401,
  "message": "account pending approval",
  "data": null
}
```

### User Management (Admin)

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/users` | List all users (optional `?status=pending`) | JWT + Admin |
| `GET` | `/api/v1/users/pending` | List pending users | JWT + Admin |
| `GET` | `/api/v1/users/:id` | Get user by ID | JWT + Admin |
| `PUT` | `/api/v1/users/:id` | Update user (except status) | JWT + Admin |
| `DELETE` | `/api/v1/users/:id` | Delete user | JWT + Admin |
| `POST` | `/api/v1/users/:id/approve` | Approve pending user | JWT + Admin |
| `POST` | `/api/v1/users/:id/reject` | Reject pending user | JWT + Admin |
| `POST` | `/api/v1/users/assign-role` | Assign role to user | JWT + Admin |

**Approval Request/Response:**
```json
// POST /api/v1/users/:id/approve
// Response (200):
{ "code": 200, "message": "user approved", "data": null }

// POST /api/v1/users/:id/reject
// Request (optional):
{ "reason": "invalid email domain" }
// Response (200):
{ "code": 200, "message": "user rejected", "data": null }
```

### Announcements

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/announcements` | List active announcements | JWT |
| `GET` | `/api/v1/announcements/all` | List all (admin) | JWT + Admin |
| `GET` | `/api/v1/announcements/:id` | Get announcement | JWT |
| `POST` | `/api/v1/announcements` | Create announcement | JWT + Admin |
| `PUT` | `/api/v1/announcements/:id` | Update announcement | JWT + Admin |
| `DELETE` | `/api/v1/announcements/:id` | Delete announcement | JWT + Admin |

**Announcement Schema:**
```json
// GET /api/v1/announcements
{
  "code": 200,
  "data": {
    "list": [
      {
        "id": 1,
        "title": "System Maintenance",
        "content": "Scheduled maintenance on 2026-05-01",
        "priority": 1,
        "author": { "id": 1, "username": "admin" },
        "isActive": true,
        "createdAt": "2026-04-28T10:00:00Z"
      }
    ],
    "total": 1
  }
}
```

---

## Service Layer Changes

### Modified: AuthService

```go
// services/auth_service.go

func (s *AuthService) Register(email, username, password string) (*models.User, error) {
    // ... existing email check ...

    user := &models.User{
        Email:    email,
        Username: username,
        Status:   models.UserStatusPending, // CHANGED: Was IsActive:true
    }
    // ... password setting and role assignment ...
}

// Login unchanged - LocalProvider.Authenticate already checks IsActive
// But we need to add status check in AuthController.Login
```

### New: AnnouncementService

```go
// services/announcement_svc.go
package services

import (
    "som-platform/models"

    "gorm.io/gorm"
)

type AnnouncementService struct {
    db *gorm.DB
}

func NewAnnouncementService(db *gorm.DB) *AnnouncementService {
    return &AnnouncementService{db: db}
}

func (s *AnnouncementService) Create(title, content string, authorID uint, priority int) (*models.Announcement, error) {
    announcement := &models.Announcement{
        Title:    title,
        Content:  content,
        AuthorID: authorID,
        Priority: priority,
        IsActive: true,
    }
    if err := s.db.Create(announcement).Error; err != nil {
        return nil, err
    }
    return announcement, nil
}

func (s *AnnouncementService) ListActive(page, pageSize int) ([]models.Announcement, int64, error) {
    var announcements []models.Announcement
    var total int64

    query := s.db.Model(&models.Announcement{}).Where("is_active = ?", true)
    query.Count(&total)
    query.Preload("Author").Order("priority DESC, created_at DESC").Offset((page-1)*pageSize).Limit(pageSize).Find(&announcements)

    return announcements, total, nil
}

func (s *AnnouncementService) ListAll(page, pageSize int) ([]models.Announcement, int64, error) {
    var announcements []models.Announcement
    var total int64

    s.db.Model(&models.Announcement{}).Count(&total)
    s.db.Preload("Author").Order("created_at DESC").Offset((page-1)*pageSize).Limit(pageSize).Find(&announcements)

    return announcements, total, nil
}

func (s *AnnouncementService) GetByID(id uint) (*models.Announcement, error) {
    var announcement models.Announcement
    if err := s.db.Preload("Author").First(&announcement, id).Error; err != nil {
        return nil, err
    }
    return &announcement, nil
}

func (s *AnnouncementService) Update(id uint, updates map[string]interface{}) error {
    return s.db.Model(&models.Announcement{}).Where("id = ?", id).Updates(updates).Error
}

func (s *AnnouncementService) Delete(id uint) error {
    return s.db.Delete(&models.Announcement{}, id).Error
}
```

---

## Session Configuration (24h)

No code changes required if using config.yaml. The JWT timeout is already configurable:

```yaml
# config.yaml
jwt:
  secret: "your-secret-key"
  timeout: 1440    # 24 hours in minutes (24 * 60)
  maxrefresh: 168  # 7 days in hours (7 * 24)
```

If `Timeout` is set to 1440, the `AuthMiddleware` in `middleware/jwt.go` will automatically use 24h:

```go
// middleware/jwt.go
Timeout: time.Minute * time.Duration(cfg.Timeout),  // 1440 minutes = 24 hours
```

**Frontend:** Update login response to show "token expires in 24 hours" in UI if needed.

---

## Casbin RBAC Extension

Add policies for announcement management:

```go
// middleware/casbin.go - seedDefaultPolicies()

// Announcement policies (admin only)
e.AddPolicy("admin", "/api/v1/announcements", "GET")        // List all
e.AddPolicy("admin", "/api/v1/announcements/all", "GET")     // List all (admin view)
e.AddPolicy("admin", "/api/v1/announcements", "POST")        // Create
e.AddPolicy("admin", "/api/v1/announcements/:id", "PUT")    // Update
e.AddPolicy("admin", "/api/v1/announcements/:id", "DELETE")  // Delete

// Regular users can only view active announcements
e.AddPolicy("viewer", "/api/v1/announcements", "GET")        // List active only
e.AddPolicy("operator", "/api/v1/announcements", "GET")     // List active only
```

User approval policies:
```go
// middleware/casbin.go - seedDefaultPolicies()

// Admin user management policies
e.AddPolicy("admin", "/api/v1/users/pending", "GET")        // List pending users
e.AddPolicy("admin", "/api/v1/users/:id/approve", "POST")   // Approve user
e.AddPolicy("admin", "/api/v1/users/:id/reject", "POST")     // Reject user
```

---

## Integration Points

### External Services
None - this milestone is self-contained within the existing stack.

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| `controllers` -> `services` | Dependency injection | `NewAnnouncementService(db)` |
| `routes` -> `controllers` | Gin router | `RegisterAnnouncementRoutes(v1, ctrl, jwtMW, casbin)` |
| `services` -> `models` | GORM queries | Standard CRUD patterns |
| `frontend` -> `backend` | REST API | JWT token in Authorization header |

### Shared Components Reused

| Existing Component | How Used |
|-------------------|----------|
| `middleware/jwt.go` | JWT validation unchanged |
| `middleware/casbin.go` | Extended with new policies |
| `middleware/cors.go` | No changes needed |
| `pkg/response/response.go` | Standard `{code, message, data}` format |
| `models/user.go` pattern | Follow same pattern for Announcement |
| `services/user_service.go` pattern | Follow same pattern for AnnouncementService |

---

## Build Order

```
Phase 1: Data Models
  ├── models/announcement.go              # NEW
  ├── models/user.go                      # MODIFY: Add status field
  └── models/init.go                      # MODIFY: AutoMigrate Announcement{}

Phase 2: Service Layer
  ├── services/announcement_svc.go         # NEW: CRUD + ListActive
  ├── services/user_service.go            # MODIFY: Add Approve/Reject/ListPending
  └── services/auth_service.go            # MODIFY: Register sets pending

Phase 3: Controller & Routes
  ├── controllers/announcement_ctrl.go     # NEW
  ├── controllers/user_controller.go      # MODIFY: Add Approve/Reject
  ├── controllers/auth_controller.go      # MODIFY: Login checks status
  ├── routes/announcement.go             # NEW
  ├── routes/user.go                     # MODIFY: Add approve/reject/pending routes
  └── routes/router.go                   # MODIFY: Register announcement routes

Phase 4: Middleware
  └── middleware/casbin.go               # MODIFY: Add announcement + approval policies

Phase 5: Frontend Integration
  ├── api/announcements.ts               # NEW
  ├── pages/Admin/UserManagement/        # NEW: List, approve, reject, assign role
  ├── pages/Admin/Announcements/         # NEW: CRUD announcements
  ├── pages/Login/                       # MODIFY: Show pending message
  └── stores/                            # MODIFY: Handle pending status
```

### Phase Dependencies

```
Phase 1 (Models)
    │
    ▼
Phase 2 (Services) ──────── Phase 4 (Middleware)
    │                           │
    ▼                           │
Phase 3 (Controllers/Routes) ◄───┘
    │
    ▼
Phase 5 (Frontend)
```

---

## Anti-Patterns to Avoid

### Anti-Pattern 1: Boolean isActive for Registration Status

**What people do:** Use `IsActive = true/false` to represent both "approved" and "registration pending".

**Why it's wrong:** Cannot distinguish between "rejected" and "not yet approved". No audit trail for rejections.

**Do this instead:** Use `Status` string field with values `pending/approved/rejected`.

### Anti-Pattern 2: Deleting Rejected Users

**What people do:** Delete user record on rejection.

**Why it's wrong:** Loses audit trail; same email could re-register immediately.

**Do this instead:** Keep rejected users with `Status = rejected`; admin can view in user list.

### Anti-Pattern 3: Announcement Deletion for Temporary Messages

**What people do:** DELETE announcement when it expires.

**Why it's wrong:** Loses history; cannot reference past announcements.

**Do this instead:** Use `IsActive = false` for soft hide; keep record for audit.

---

## Sources

**Confidence Level:** HIGH (verified against existing codebase patterns)

- Existing `models/user.go` - User model structure
- Existing `models/role.go` - Role model pattern
- Existing `services/auth_service.go` - Auth service pattern
- Existing `services/user_service.go` - User service pattern
- Existing `middleware/jwt.go` - JWT middleware with configurable timeout
- Existing `middleware/casbin.go` - RBAC policy pattern
- Existing `routes/router.go` - Route registration pattern

---

## Gaps to Address

1. **Email Notification:** Registration approval currently is manual with no email sent. Future: Integrate email service (SMTP or企微 webhook) for approval notifications.

2. **Rejection Reason:** While API accepts rejection reason, no storage mechanism exists. Future: Add `rejection_reason` field to User model.

3. **Announcement Expiration:** No scheduled expiration for announcements. Future: Add `expires_at` field if timed announcements needed.

4. **Audit Trail:** Registration approvals should be audited. Future: Extend `AuditLog` model with `UserApproval` event type.

5. **LDAP Integration:** v1.3 focuses on local auth. Future LDAP integration should bypass registration approval flow.

---

## v1.3 Roadmap Implications

Based on this architecture research:

1. **Phase 1 (Models)** must complete before any service changes - no parallel work possible
2. **Phase 4 (Casbin)** can start after Phase 1 since it only adds policies
3. **Phase 5 (Frontend)** should start after Phase 3 API endpoints are defined
4. **JWT 24h configuration** is purely config change - no code work needed

*Architecture research for: v1.3 User Management & Registration Approval*
*Researched: 2026-04-28*
