# Phase 15: Backend API Extension - Research

**Researched:** 2026-04-29
**Domain:** Go/Gin REST API, GORM ORM, JWT authentication
**Confidence:** HIGH

## Summary

Phase 15 delivers two REST API endpoints: `GET /roles` for role list with optional `isActive` filtering, and `GET /users/:id/approval-records` for approval history with admin preloading. Both endpoints follow existing MVC patterns established in prior phases. The implementation requires new service methods and controller handlers, with authorization logic distinguishing between regular users (own records only) and admins (all records).

**Primary recommendation:** Add `GetApprovalHistory` method to existing UserService (rather than creating new RoleService), add `ListRoles` method to UserService or create lightweight RoleService, and register new routes in `routes/user.go`. Use GORM Preload for admin data in approval records response.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-17:** `GET /roles` supports `isActive` filtering parameter
- **D-18:** `GET /users/:id/approval-records` response includes admin preloaded info: `[{id, userId, action, reason, createdAt, admin: {id, username}}]`
- **D-19:** Authorization - regular users can only view their own approval records, admins can view any user's records
- **D-01:** User Status enum: `pending` / `approved` / `rejected`
- **D-05:** Rejection reason stored in `user_approval_records` table
- **D-10:** Role change triggers `e.InvalidateCache()` cache invalidation
- **D-13:** Both Approve and Reject operations create `user_approval_records` entries

### Claude's Discretion
- RoleService naming (create new service or add to UserService)
- Whether approval records need pagination (small dataset likely no)
- Error response codes

### Deferred Ideas (OUT OF SCOPE)
- Frontend hooks and components (Phase 16)
- User list page integration (Phase 17)
- Role CRUD API (beyond v1.4)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ROLE-ASSIGN-02 | Role assignment modal displays role Select dropdown populated from GET /roles | `GET /roles` endpoint implementation |
| APPROVAL-HIST-01 | Admin can view user's approval history records via side Drawer | `GET /users/:id/approval-records` endpoint implementation |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Gin | v1.12.0 | HTTP framework | Project locked |
| GORM | v1.31.1 | ORM | Project locked |
| gin-jwt/v2 | v2.10.3 | JWT authentication | Project locked |
| Casbin | v2.135.0 | Authorization | Project locked |
| Zap | v1.27.1 | Logging | Project locked |

### No New Dependencies Required
This phase uses only existing project dependencies.

## Architecture Patterns

### Recommended Project Structure
```
services/
├── user_service.go     # Add GetApprovalHistory(), ListRoles() methods
├── role_service.go     # OR create new (per planner discretion)
controllers/
├── user_controller.go  # Add GetApprovalHistory handler
routes/
├── user.go             # Register new routes
```

### Pattern 1: GORM Preload with Association
**What:** Loading related entities to avoid N+1 queries
**When to use:** When response needs related entity data (e.g., admin username in approval records)
**Example:**
```go
// Source: models/user_approval.go + existing patterns
var records []models.UserApprovalRecord
s.db.Preload("Admin").Where("user_id = ?", userID).Find(&records)
// Admin is loaded via AdminID foreign key
```

### Pattern 2: JWT Claims Extraction for Authorization
**What:** Extracting user identity and role from JWT token
**When to use:** Authorization checks in controller or middleware
**Example:**
```go
// Source: controllers/user_controller.go line 98
adminID := c.MustGet("userId").(uint) // Current user ID from JWT

// Source: middleware/casbin.go
claims := jwt.ExtractClaims(c)
role, _ := claims["role"].(string) // User role from JWT
```

### Pattern 3: Response Format
**What:** Unified API response structure
**When to use:** All API responses
**Example:**
```go
// Source: pkg/response/response.go
response.Success(c, gin.H{"code": 0, "message": "success", "data": data})
response.Error(c, 500, err.Error())
```

## Runtime State Inventory

> This section is not applicable - Phase 15 is a pure backend API extension with no rename/refactor/migration operations.

## Common Pitfalls

### Pitfall 1: UserApprovalRecord Missing Admin Association
**What goes wrong:** Preload("Admin") fails because UserApprovalRecord has `AdminID` field but no `Admin` relation defined
**Why it happens:** The model only defines `AdminID uint` without GORM `foreignKey` or `Preload` association
**How to avoid:** Add `Admin User gorm:"foreignKey:AdminID" json:"admin"` to UserApprovalRecord model, OR use `Preload("Admin", func(db *gorm.DB) *gorm.DB { return db.Select("id, username") })` to explicitly specify the relation

### Pitfall 2: Authorization Check Missing UserID Match
**What goes wrong:** Regular users can view other users' approval records
**Why it happens:** Forgetting to check if `currentUserID == targetUserID` for non-admin users
**How to avoid:** Implement authorization check:
```go
claims := jwt.ExtractClaims(c)
role, _ := claims["role"].(string)
currentUserID := c.MustGet("userId").(uint)
if role != "admin" && currentUserID != targetUserID {
    response.Error(c, 403, "permission denied")
    return
}
```

### Pitfall 3: Soft-Deleted Roles Included in List
**What goes wrong:** Role dropdown shows deleted roles
**Why it happens:** GORM's soft delete automatically filters `DeletedAt` records, but explicit filter needed with `isActive` parameter
**How to avoid:** Handle `isActive` filter with GORM scope:
```go
query := s.db.Model(&models.Role{})
if isActive := c.Query("isActive"); isActive == "true" {
    query = query.Where("deleted_at IS NULL")
}
query.Find(&roles)
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Response format | Custom JSON marshal | `pkg/response` package | Consistent API format across all endpoints |
| Authorization | Manual role checks | JWT claims extraction + role comparison | Standard pattern already established |
| Query building | String concatenation | GORM chain methods | SQL injection prevention, readability |

## Code Examples

### List Roles with Optional isActive Filter
```go
// In UserService or new RoleService (D-17)
func (s *UserService) ListRoles(isActive string) ([]models.Role, error) {
    var roles []models.Role
    query := s.db.Model(&models.Role{})
    if isActive == "true" {
        query = query.Where("deleted_at IS NULL")
    }
    query.Find(&roles)
    return roles, nil
}
```

### Get Approval History with Admin Preload (D-18)
```go
// In UserService
func (s *UserService) GetApprovalHistory(userID uint) ([]models.UserApprovalRecord, error) {
    var records []models.UserApprovalRecord
    err := s.db.Preload("Admin").Where("user_id = ?", userID).Order("created_at DESC").Find(&records).Error
    return records, err
}
```

### Controller Handler with Authorization (D-19)
```go
// In UserController
func (ctrl *UserController) GetApprovalHistory(c *gin.Context) {
    targetUserID, _ := strconv.ParseUint(c.Param("id"), 10, 64)
    currentUserID := c.MustGet("userId").(uint)

    claims := jwt.ExtractClaims(c)
    role, _ := claims["role"].(string)

    // Authorization: regular users can only view own records
    if role != "admin" && currentUserID != targetUserID {
        response.Error(c, 403, "permission denied")
        return
    }

    records, err := ctrl.svc.GetApprovalHistory(uint(targetUserID))
    if err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    response.Success(c, records)
}
```

### Route Registration
```go
// In routes/user.go - RegisterUserRoutes function
users.GET("/:id/approval-records", ctrl.GetApprovalHistory)
users.GET("/roles", ctrl.ListRoles) // D-17: isActive filter via query param
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Role listing via User queries | Dedicated GET /roles endpoint | Phase 15 | Frontend role dropdown reuse |
| Approval records not queryable | GET /users/:id/approval-records | Phase 15 | Audit trail accessible |

## Open Questions

1. **RoleService vs UserService extension**
   - What we know: No existing RoleService found; roles are accessed via User.Role relation
   - What's unclear: Whether to create dedicated RoleService or extend UserService
   - Recommendation: Extend UserService with ListRoles() method (minimal change), create RoleService if role operations grow

2. **Pagination for approval records**
   - What we know: CONTEXT.md suggests small dataset likely no pagination
   - What's unclear: Actual record volume for heavy usage
   - Recommendation: Implement without pagination first; add if needed based on performance

## Environment Availability

Step 2.6: SKIPPED (no external dependencies beyond project codebase - Go 1.25.0, Gin v1.12.0 already verified in go.mod)

## Sources

### Primary (HIGH confidence)
- `models/role.go` - Role model structure with soft delete
- `models/user_approval.go` - UserApprovalRecord model with AdminID field
- `services/user_service.go` - Existing service patterns (List, GetByID, Preload usage)
- `controllers/user_controller.go` - Controller handler patterns with JWT claims
- `pkg/response/response.go` - Unified response format
- `routes/user.go` - Route registration patterns
- `middleware/casbin.go` - Authorization middleware pattern

### Secondary (MEDIUM confidence)
- Go/Gin v1.12.0 standard patterns - well-established in project

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - all libraries are project-standard, no new dependencies
- Architecture: HIGH - follows existing MVC patterns exactly
- Pitfalls: MEDIUM - identified via code review, Preload association gap is theoretical but likely

**Research date:** 2026-04-29
**Valid until:** 2026-05-29 (30 days - stable domain)
