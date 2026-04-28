# Stack Research: User Management & Registration Approval (v1.3)

**Domain:** User registration approval workflow, admin user management, session extension, system announcements
**Project:** SOM-Platform v1.3
**Researched:** 2026-04-28
**Confidence:** MEDIUM (based on existing project patterns and training knowledge; web verification blocked)

---

## Recommended Stack

### Core Assessment: No New Backend Libraries Required

The existing technology stack already covers all v1.3 requirements:

| Requirement | Existing Solution | Changes Needed |
|------------|-------------------|----------------|
| User status/approval | `User.IsActive` boolean | Extend to enum status (`pending`, `approved`, `rejected`) |
| JWT authentication | `github.com/appleboy/gin-jwt/v2` | Config timeout change to 24h |
| RBAC | `casbin/casbin/v2` | Add new policy rules for approval endpoints |
| Announcement storage | GORM + MySQL | New model, no new library |
| Admin UI | Ant Design v5 | Already in stack |

**Rationale:** The registration approval workflow is a data model and business logic change, not a technology addition. JWT refresh token mechanism already exists via `MaxRefresh` config.

---

## Data Model Changes

### User Status Field (Migration Required)

```go
// models/user.go — Add Status field
type User struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Email     string         `gorm:"type:varchar(255);uniqueIndex;not null" json:"email"`
    Username  string         `gorm:"type:varchar(100);not null" json:"username"`
    Password  string         `gorm:"type:varchar(255);not null" json:"-"`
    RoleID    uint           `gorm:"index" json:"roleId"`
    Role      Role           `gorm:"foreignKey:RoleID" json:"role"`
    Status    string         `gorm:"type:varchar(20);default:'pending'" json:"status"` // NEW: pending/approved/rejected
    IsActive  bool           `gorm:"default:true" json:"isActive"`                     // Kept for future use (disable vs reject)
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// Status constants
const (
    UserStatusPending   = "pending"
    UserStatusApproved  = "approved"
    UserStatusRejected  = "rejected"
)
```

### Announcement Model (New)

```go
// models/announcement.go — New model
type Announcement struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Title     string         `gorm:"type:varchar(255);not null" json:"title"`
    Content   string         `gorm:"type:text" json:"content"`
    Priority  string         `gorm:"type:varchar(20);default:'normal'" json:"priority"` // low/normal/high/urgent
    Status    string         `gorm:"type:varchar(20);default:'draft'" json:"status"`   // draft/published/archived
    StartTime *time.Time     `gorm:"index" json:"startTime"`                           // Optional: schedule start
    EndTime   *time.Time     `gorm:"index" json:"endTime"`                             // Optional: schedule end
    CreatedBy uint           `gorm:"index" json:"createdBy"`
    Creator   User           `gorm:"foreignKey:CreatedBy" json:"creator"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
```

---

## JWT Session Extension

### Configuration Change (No Code Change Required)

```yaml
# config.yaml
jwt:
  secret: "${JWT_SECRET}"
  timeout: 1440        # CHANGE: 1440 minutes = 24 hours (was likely shorter)
  maxrefresh: 168       # 168 hours = 7 days (refresh token window)
```

**Key insight:** The `appleboy/gin-jwt/v2` library already supports refresh tokens via `MaxRefresh`. Users can call `POST /api/v1/auth/refresh` to extend their session. The frontend TanStack Query can handle automatic token refresh.

### Login Flow Change (Code Change Required)

```go
// services/auth_service.go — Update LocalProvider.Authenticate
func (p *LocalProvider) Authenticate(email, password string) (*models.User, error) {
    var user models.User
    if err := p.DB.Preload("Role").Where("email = ?", email).First(&user).Error; err != nil {
        return nil, errors.New("user not found")
    }
    if !user.CheckPassword(password) {
        return nil, errors.New("invalid password")
    }
    if !user.IsActive {
        return nil, errors.New("user is disabled")
    }
    if user.Status != UserStatusApproved {  // NEW CHECK
        return nil, errors.New("account pending approval")
    }
    return &user, nil
}
```

### Registration Flow Change (Code Change Required)

```go
// services/auth_service.go — Update Register
func (s *AuthService) Register(email, username, password string) (*models.User, error) {
    // ... existing email check ...

    user := &models.User{
        Email:   email,
        Username: username,
        Status:  UserStatusPending,  // CHANGE: was IsActive: true
        IsActive: false,            // CHANGE: inactive until approved
    }
    // ... rest unchanged ...
}
```

---

## Announcement API Design

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/announcements` | List published announcements | Any authenticated |
| `GET` | `/api/v1/announcements/:id` | Get announcement detail | Any authenticated |
| `POST` | `/api/v1/announcements` | Create announcement | Admin only |
| `PUT` | `/api/v1/announcements/:id` | Update announcement | Admin only |
| `DELETE` | `/api/v1/announcements/:id` | Delete announcement | Admin only |
| `PATCH` | `/api/v1/announcements/:id/status` | Publish/archive | Admin only |

---

## User Approval API Design

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/users/pending` | List pending users | Admin only |
| `POST` | `/api/v1/users/:id/approve` | Approve user | Admin only |
| `POST` | `/api/v1/users/:id/reject` | Reject user | Admin only |
| `GET` | `/api/v1/users` | List all users | Admin only |

---

## Casbin Policy Additions

```go
// services/casbin_service.go — Add to seedDefaultPolicies

// Announcement management (admin only)
e.AddPolicy("admin", "/api/v1/announcements", "POST")
e.AddPolicy("admin", "/api/v1/announcements/:id", "PUT")
e.AddPolicy("admin", "/api/v1/announcements/:id", "DELETE")
e.AddPolicy("admin", "/api/v1/announcements/:id/status", "PATCH")

// User approval (admin only)
e.AddPolicy("admin", "/api/v1/users/pending", "GET")
e.AddPolicy("admin", "/api/v1/users/:id/approve", "POST")
e.AddPolicy("admin", "/api/v1/users/:id/reject", "POST")
```

---

## Frontend Components (Ant Design v5)

All components already available in existing Ant Design v5 stack:

| Component | Purpose | Ant Design Component |
|-----------|---------|---------------------|
| User list table | Display users with status | `<Table>` |
| Pending user list | Users awaiting approval | `<Table>` with filters |
| Approval modal | Approve/reject with comment | `<Modal>` + `<Radio>` |
| Role assignment | Change user role | `<Select>` + `<Modal>` |
| Announcement list | Display announcements | `<List>` or `<Table>` |
| Announcement editor | Create/edit announcements | `<Form>` + `<Input>` + `<Editor>` |
| Announcement priority badge | Visual priority indicator | `<Tag>` or `<Badge>` |

### New Frontend Pages

```
frontend/src/pages/
├── UserManagement/
│   ├── index.tsx              # User list with status
│   ├── PendingUsersPage.tsx   # Pending approval list
│   └── UserDetailModal.tsx    # View/edit user
├── Announcements/
│   ├── index.tsx              # Announcement list
│   ├── CreatePage.tsx         # Create announcement
│   └── EditPage.tsx           # Edit announcement
```

### Frontend API Hooks

```typescript
// hooks/useUsers.ts — Extend existing
export const usePendingUsers = () => useQuery({
    queryKey: ['users', 'pending'],
    queryFn: () => api.get('/users/pending'),
})

export const useApproveUser = () => useMutation({
    mutationFn: (userId: number) => api.post(`/users/${userId}/approve`),
})

export const useRejectUser = () => useMutation({
    mutationFn: ({ userId, reason }: { userId: number; reason: string }) =>
        api.post(`/users/${userId}/reject`, { reason }),
})

// hooks/useAnnouncements.ts — New
export const useAnnouncements = () => useQuery({
    queryKey: ['announcements'],
    queryFn: () => api.get('/announcements'),
    // Auto-refresh every 5 minutes for active announcements
    refInterval: 5 * 60 * 1000,
})
```

---

## Alternatives Considered

### Refresh Token Pattern (Not Needed)

**Alternative:** Implement separate refresh token storage in Redis.

**Why not:** The existing `MaxRefresh` mechanism in `appleboy/gin-jwt/v2` handles sliding window token refresh. Adding Redis for refresh tokens adds complexity without benefit for this scale.

### State Machine Library (Not Needed)

**Alternative:** Use a workflow library like `steamcated/state machine` for user approval flow.

**Why not:** The approval workflow is simple (pending -> approved/rejected). A formal state machine adds unnecessary complexity. Simple status field with validation is sufficient.

### Dedicated Notification Library (Not Needed)

**Alternative:** Use pub/sub library like `gorilla/websocket` + Redis for real-time announcement push.

**Why not:** Announcements are read infrequently. Polling every 5 minutes is sufficient. Real-time push adds connection management complexity.

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| Separate approval queue system | Over-engineering for simple status field | User.Status column |
| JWT token stored in Redis | Unnecessary for 50-200 user scale | Built-in MaxRefresh |
| WebSocket for announcements | SSE/polling sufficient for read-heavy | TanStack Query polling |
| Formal state machine library | Adds complexity, simple status is enough | Status enum |

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| `appleboy/gin-jwt/v2` | Gin v1.10.x | Already in use |
| `casbin/casbin/v2` | Gin, any DB | Already in use |
| Ant Design v5 | React 19, Vite 6 | Already in use |
| GORM v2 | MySQL 8.0 | Already in use |

---

## Sources

- **JWT Library:** [appleboy/gin-jwt](https://github.com/appleboy/gin-jwt) — Already in project
- **Casbin:** [casbin/casbin](https://github.com/casbin/casbin) — Already in project
- **Existing Patterns:** `services/auth_service.go`, `models/user.go` — Project-specific
- **Ant Design:** [ant.design](https://ant.design/) — Already in project stack

**Note:** Web search unavailable for verification. Recommendations based on existing project patterns and training knowledge. Confidence MEDIUM.

---
*Stack research for: User Management & Registration Approval v1.3*
*Researched: 2026-04-28*
