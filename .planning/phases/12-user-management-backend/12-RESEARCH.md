# Phase 12: User Management Backend - Research

**Researched:** 2026-04-28
**Domain:** Go/Gin backend - User registration approval workflow and admin role assignment API
**Confidence:** HIGH

## Summary

Phase 12 implements the user registration approval workflow and admin role assignment API for SOM-Platform. The phase builds on existing infrastructure: User model with Status enum (pending/approved/rejected), UserApprovalRecord model for audit trail, UserService with AssignRoleWithCacheInvalidation method, and Casbin-based authorization.

**Key findings:**
1. USER-01 requires no new endpoints - registration already exists, but AuthService.Register has a bug (Status not set)
2. USER-02/USER-04 reuse existing List endpoint with added status filter parameter
3. USER-03 requires new approval endpoints with transaction support
4. USER-05 requires fixing AssignRole to use cache invalidation
5. Two new service methods needed: ListPendingUsers, ApproveUser, RejectUser

**Primary recommendation:** Follow REST resource-based routing for approval endpoints as per D-12.

---

## User Constraints (from CONTEXT.md)

### Locked Decisions

| ID | Decision |
|----|----------|
| D-01 | User Status enum: pending / approved / rejected |
| D-02 | New user registration Status = pending, login blocked until approved |
| D-03 | Rejection requires reason field |
| D-04 | Rejected users can resubmit registration |
| D-05 | Rejection reason stored in user_approval_records table |
| D-10 | Role change calls e.InvalidateCache() via AssignRoleWithCacheInvalidation |
| D-12 | REST approval endpoints: POST /pending-users/:id/approve, POST /pending-users/:id/reject |
| D-13 | Both approve and reject create user_approval_records |
| D-14 | Unified user list: GET /users?status=pending&page=1&pageSize=20 |
| D-15 | Fix AssignRole to use AssignRoleWithCacheInvalidation (bug fix from Phase 11) |
| D-16 | Fix AuthService.Register to set Status = pending (bug fix from Phase 11) |

### Claude's Discretion
- Pagination parameter naming (page/pageSize) — follow Phase 11 existing pattern
- Reject request body structure — reason field validation
- Error codes for specific error cases

### Deferred Ideas (OUT OF SCOPE)
- Email notifications (EMAIL-01) → v1.4+
- Audit logging (AUDIT-01) → v1.4+
- LDAP integration (LDAP-01) → future
- Bulk role assignment (BULK-01) → v1.4+

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| USER-01 | User submits registration application | Existing /auth/register endpoint (bug: missing Status=pending) |
| USER-02 | Admin views pending users list | Extend List with status filter |
| USER-03 | Admin approves/rejects with reason | New approval endpoints with transaction |
| USER-04 | Admin views all users with status filter | Unified List with optional status param |
| USER-05 | Admin assigns/changes user roles | Fix AssignRole to use cache invalidation |

---

## Standard Stack

This phase uses existing project stack - no new dependencies required.

| Library | Version | Purpose | Source |
|---------|---------|---------|--------|
| Go | 1.24+ | Runtime | Project constraint |
| Gin | v1.10.x | HTTP framework | Project standard |
| GORM | latest | ORM | Project standard |
| Casbin | v2 | RBAC authorization | Project standard |

**No new packages required.**

---

## Architecture Patterns

### Recommended Project Structure
```
services/user_service.go    # Existing - extend with new methods
controllers/user_controller.go  # Existing - add new handlers
routes/user.go              # Existing - add new routes
```

### Pattern 1: Transaction-based Approval Workflow

Both approve and reject operations require atomic updates to User.Status and creation of UserApprovalRecord.

**Implementation pattern:**
```go
func (s *UserService) ApproveUser(userID, adminID uint) error {
    return s.db.Transaction(func(tx *gorm.DB) error {
        // Update user status
        if err := tx.Model(&User{}).Where("id = ?", userID).Update("status", UserStatusApproved).Error; err != nil {
            return err
        }
        // Create approval record
        record := &UserApprovalRecord{
            UserID:  userID,
            Action:  "approve",
            AdminID: adminID,
        }
        return tx.Create(record).Error
    })
}
```

**Source:** Standard GORM transaction pattern (HIGH confidence)

### Pattern 2: Status Filter on List

Extend existing List method to accept optional status parameter.

**Implementation pattern:**
```go
func (s *UserService) List(page, pageSize int, status string) ([]User, int64, error) {
    var users []User
    var total int64
    query := s.db.Model(&User{})
    if status != "" {
        query = query.Where("status = ?", status)
    }
    query.Count(&total)
    query.Preload("Role").Offset((page-1)*pageSize).Limit(pageSize).Find(&users)
    return users, total, nil
}
```

**Source:** GORM where clause pattern (HIGH confidence)

### Pattern 3: Admin-only Route Middleware

Approval endpoints require JWT authentication + admin role check via CasbinMiddleware.

**Existing pattern from routes/router.go:**
```go
admin := v1.Group("/admin")
admin.Use(func(c *gin.Context) {
    claims := jwt.ExtractClaims(c)
    role, _ := claims["role"].(string)
    if role != "admin" {
        c.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
        return
    }
    c.Next()
})
```

**For new approval routes:** Apply same pattern or use existing CasbinMiddleware with policy check.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Role change cache invalidation | Custom cache clearing | AssignRoleWithCacheInvalidation | Already implemented, ensures immediate permission effect |
| Approval audit trail | Custom logging | UserApprovalRecord model | Structured, queryable, consistent with D-05 |
| User status validation | Custom checks | UserStatus constants | Type-safe enum |

**Key insight:** Phase 11 already solved the hard problems (cache invalidation, status enum). Phase 12 reuses these solutions.

---

## Common Pitfalls

### Pitfall 1: Race Condition in Multi-Admin Approval
**What goes wrong:** Two admins approve/reject same user simultaneously, resulting in inconsistent state.
**Why it happens:** Separate UPDATE and CREATE operations without transaction.
**How to avoid:** Wrap both operations in `db.Transaction()`.
**Warning signs:** Approval records created for users that were already processed.

### Pitfall 2: Status Filter Missing Default Scope
**What goes wrong:** Status filter applied but soft-deleted users still appear.
**Why it happens:** GORM soft delete is automatic when DeletedAt is set, but only if query doesn't override the scope.
**How to avoid:** Ensure query uses `s.db.Model(&User{})` not `s.db.Unscoped()`.

### Pitfall 3: AssignRole Using Wrong Method
**What goes wrong:** Role change takes until Casbin cache expires (not immediate).
**Why it happens:** UserController.AssignRole calls `svc.AssignRole` instead of `svc.AssignRoleWithCacheInvalidation`.
**How to avoid:** Per D-15, use AssignRoleWithCacheInvalidation.

### Pitfall 4: Register Creates Active User
**What goes wrong:** New users can login before approval because Status defaults to NULL.
**Why it happens:** AuthService.Register doesn't set Status field.
**How to avoid:** Per D-16, set Status = UserStatusPending in Register.

---

## Code Examples

### Bug Fix: AuthService.Register (D-16)
**File:** `services/auth_service.go`

Current code (line 58):
```go
user := &models.User{Email: email, Username: username, IsActive: true}
```

Fixed code:
```go
user := &models.User{Email: email, Username: username, IsActive: true, Status: models.UserStatusPending}
```

### Bug Fix: UserController.AssignRole (D-15)
**File:** `controllers/user_controller.go`

Current code (line 73):
```go
if err := ctrl.svc.AssignRole(req.UserID, req.RoleID); err != nil {
```

Fixed code:
```go
if err := ctrl.svc.AssignRoleWithCacheInvalidation(req.UserID, req.RoleID); err != nil {
```

### New Service Method: List with Status Filter
**File:** `services/user_service.go`

```go
func (s *UserService) List(page, pageSize int, status string) ([]models.User, int64, error) {
    var users []models.User
    var total int64
    query := s.db.Model(&models.User{})
    if status != "" {
        query = query.Where("status = ?", status)
    }
    query.Count(&total)
    query.Preload("Role").Offset((page-1)*pageSize).Limit(pageSize).Find(&users)
    return users, total, nil
}
```

### New Service Method: ApproveUser
**File:** `services/user_service.go`

```go
func (s *UserService) ApproveUser(userID, adminID uint) error {
    return s.db.Transaction(func(tx *gorm.DB) error {
        if err := tx.Model(&models.User{}).Where("id = ? AND status = ?", userID, models.UserStatusPending).Update("status", models.UserStatusApproved).Error; err != nil {
            return err
        }
        record := &models.UserApprovalRecord{
            UserID:  userID,
            Action:  "approve",
            AdminID: adminID,
        }
        return tx.Create(record).Error
    })
}
```

### New Service Method: RejectUser
**File:** `services/user_service.go`

```go
func (s *UserService) RejectUser(userID, adminID uint, reason string) error {
    return s.db.Transaction(func(tx *gorm.DB) error {
        if err := tx.Model(&models.User{}).Where("id = ? AND status = ?", userID, models.UserStatusPending).Update("status", models.UserStatusRejected).Error; err != nil {
            return err
        }
        record := &models.UserApprovalRecord{
            UserID:  userID,
            Action:  "reject",
            Reason:  reason,
            AdminID: adminID,
        }
        return tx.Create(record).Error
    })
}
```

### New Controller Methods
**File:** `controllers/user_controller.go`

```go
// List handles GET /users?status=&page=&pageSize=
func (ctrl *UserController) List(c *gin.Context) {
    page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
    status := c.Query("status")
    users, total, err := ctrl.svc.List(page, pageSize, status)
    // ... response
}

// GetPendingUsers handles GET /pending-users (USER-02)
func (ctrl *UserController) GetPendingUsers(c *gin.Context) {
    page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(c.DefaultQuery("pageSize", "20"))
    users, total, err := ctrl.svc.ListPendingUsers(page, pageSize)
    // ... response
}

// ApproveUser handles POST /pending-users/:id/approve (USER-03)
func (ctrl *UserController) ApproveUser(c *gin.Context) {
    id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
    adminID := c.MustGet("userId").(uint)
    if err := ctrl.svc.ApproveUser(uint(id), adminID); err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    response.Success(c, nil)
}

// RejectUser handles POST /pending-users/:id/reject (USER-03)
func (ctrl *UserController) RejectUser(c *gin.Context) {
    id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
    adminID := c.MustGet("userId").(uint)
    var req struct {
        Reason string `json:"reason" binding:"required"`
    }
    if err := c.ShouldBind(&req); err != nil {
        response.Error(c, 400, err.Error())
        return
    }
    if err := ctrl.svc.RejectUser(uint(id), adminID, req.Reason); err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    response.Success(c, nil)
}
```

### New Routes
**File:** `routes/user.go`

```go
func RegisterUserRoutes(rg *gin.RouterGroup, ctrl *controllers.UserController, jwtMW *jwt.GinJWTMiddleware, casbinSvc *services.CasbinService) {
    users := rg.Group("/users")
    users.Use(jwtMW.MiddlewareFunc())
    users.Use(middleware.CasbinMiddleware(casbinSvc))
    {
        users.GET("", ctrl.List)  // Updated to handle status filter
        users.GET("/:id", ctrl.GetByID)
        users.PUT("/:id", ctrl.Update)
        users.DELETE("/:id", ctrl.Delete)
        users.POST("/assign-role", ctrl.AssignRole)  // Already uses AssignRoleWithCacheInvalidation
    }

    // Pending users routes (admin only - per D-12)
    pendingUsers := rg.Group("/pending-users")
    pendingUsers.Use(jwtMW.MiddlewareFunc())
    pendingUsers.Use(func(c *gin.Context) {
        claims := jwt.ExtractClaims(c)
        role, _ := claims["role"].(string)
        if role != "admin" {
            c.AbortWithStatusJSON(403, gin.H{"code": 403, "message": "Forbidden: admin role required"})
            return
        }
        c.Next()
    })
    {
        pendingUsers.GET("", ctrl.GetPendingUsers)           // USER-02
        pendingUsers.POST("/:id/approve", ctrl.ApproveUser) // USER-03
        pendingUsers.POST("/:id/reject", ctrl.RejectUser)    // USER-03
    }
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| User status as boolean (active/inactive) | User status as enum (pending/approved/rejected) | Phase 11 | Enables approval workflow |
| Role change requires cache TTL expiry | Immediate cache invalidation via BuildRoleLinks() | Phase 11 D-10 | Permission changes take effect immediately |
| Registration auto-approves | Registration requires admin approval | Phase 11 AUTH-01 | Security control |

**No changes in this phase.**

---

## Open Questions

1. **Casbin policies for new endpoints**
   - What we know: Admin policies for /pending-users/* need to be added to seedDefaultPolicies()
   - What's unclear: Whether to use explicit paths or wildcard patterns
   - Recommendation: Use explicit paths matching D-12 endpoint design

2. **Rejected user resubmission behavior**
   - What we know: D-04 says rejected users can resubmit
   - What's unclear: Whether resubmission creates new user record or reuses existing
   - Recommendation: Treat as new registration (same email/username = update existing Status to pending)

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies - purely backend code/config changes)

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard library testing |
| Config file | None |
| Quick run command | `go test ./services/... -run TestUser -v` |
| Full suite command | `go test ./...` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| USER-01 | Registration sets Status=pending | unit | `go test ./services/... -run TestRegisterPending` | test file needed |
| USER-02 | List pending users with pagination | unit | `go test ./services/... -run TestListPending` | test file needed |
| USER-03 | Approve/reject creates approval record | unit | `go test ./services/... -run TestApproval` | test file needed |
| USER-04 | List users with status filter | unit | `go test ./services/... -run TestListStatus` | test file needed |
| USER-05 | AssignRole invalidates cache | unit | `go test ./services/... -run TestAssignRole` | test file needed |

### Wave 0 Gaps
- [ ] `services/user_service_test.go` — covers USER-01~05 service layer tests
- [ ] `services/auth_service_test.go` — covers AuthService.Register bug fix (D-16)
- [ ] `controllers/user_controller_test.go` — covers controller handlers
- Framework install: N/A (using Go standard testing)

---

## Sources

### Primary (HIGH confidence)
- `models/user.go` - UserStatus constants, User model structure
- `models/user_approval.go` - UserApprovalRecord model (D-05)
- `services/user_service.go` - AssignRoleWithCacheInvalidation (D-10)
- `services/auth_service.go` - Register bug (D-16)
- `controllers/user_controller.go` - AssignRole bug (D-15)
- `routes/router.go` - Route registration pattern
- `routes/user.go` - Existing user routes
- `middleware/casbin.go` - CasbinMiddleware pattern

### Secondary (MEDIUM confidence)
- GORM documentation - Transaction pattern, Where clause filtering

### Tertiary (LOW confidence)
- None required - codebase patterns are well-established

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - using existing project stack
- Architecture: HIGH - established MVC pattern
- Pitfalls: HIGH - transaction and cache invalidation issues well understood

**Research date:** 2026-04-28
**Valid until:** 2026-05-28 (30 days for stable patterns)
