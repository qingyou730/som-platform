# Phase 11: Auth Foundation & Data Models - Research

**Researched:** 2026-04-28
**Domain:** Go Authentication & Session Security (JWT + Refresh Token + Redis)
**Confidence:** MEDIUM-HIGH

## Summary

Phase 11 establishes the authentication foundation for v1.3's user management milestone. The core technical work involves: (1) adding a User Status field to enforce registration approval before login, (2) implementing Refresh Token with Redis storage and httpOnly cookies, (3) configuring JWT 24-hour validity, and (4) ensuring Casbin policy cache invalidates on role changes. All libraries are already in use (gin-jwt, go-redis, Casbin), reducing integration risk.

**Primary recommendation:** Implement Refresh Token as a separate custom service layer since gin-jwt's built-in refresh doesn't support httpOnly cookies natively. The existing `appleboy/gin-jwt/v2` library will handle access token generation, but refresh token storage/retrieval/revocation requires custom Redis logic.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** User 表增加 `Status` 字段，枚举值：`pending` / `approved` / `rejected`
- **D-02:** 新用户注册后 Status 直接为 `pending`，禁止注册即登录
- **D-03:** 管理员拒绝注册申请时**必须填写拒绝原因**（不能为空）
- **D-04:** 被拒绝的用户**可以重新提交注册申请**（新申请覆盖旧的 rejected 记录）
- **D-05:** 拒绝原因存储在**独立的审批记录表**（`user_approval_records`）
- **D-06:** JWT 访问令牌有效期为 **24 小时**
- **D-07~D-09:** Refresh Token 存入 Redis，key = `refresh_token:{userId}:{sessionId}`，存入 httpOnly cookie 带 Secure + SameSite=Strict
- **D-10:** 角色变更时调用 `e.InvalidateCache()` 主动失效 Casbin 缓存
- **D-11:** 多管理员同时审批同一用户时使用数据库**事务**处理

### Claude's Discretion
- Session ID 生成策略（UUID 或 Snowflake）
- Refresh Token 过期时间（建议 7 天）
- 具体数据库事务隔离级别

### Deferred Ideas (OUT OF SCOPE)
- 用户注册 API（USER-01）→ Phase 12
- 管理员审批 API（USER-02~05）→ Phase 12
- 公告功能（ANNOUNCEMENT-01~03）→ Phase 13
- 邮件通知（EMAIL-01）→ v1.4+

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | 用户注册后状态为 `pending`，登录时检查 `Status == approved` 才发放 JWT | User model Status field + Login flow modification |
| AUTH-02 | JWT 访问令牌有效期延长至 24 小时 | Config change `jwt.timeout` from 15min to 1440min |
| AUTH-03 | 实现 Refresh Token 机制（短期 access token + httpOnly cookie 存储 refresh token + Redis 存储支持撤销） | Custom RefreshTokenService with Redis + httpOnly cookie |
| SESSION-01 | Refresh Token 存入 httpOnly cookie（防 XSS），带 Secure + SameSite 属性 | Gin `c.SetCookie()` with httpOnly, Secure, SameSite=Strict |
| SESSION-02 | Casbin 策略缓存在角色变更时调用 `e.InvalidateCache()` 主动失效 | CasbinService method + UserService integration |
| SESSION-03 | Refresh Token 支持 Redis 撤销，管理员可强制用户下线 | Redis key deletion + admin API endpoint |

## Standard Stack

### Core (Already in use)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| github.com/appleboy/gin-jwt/v2 | latest | JWT access token generation/validation | Gin ecosystem standard, already in use |
| github.com/redis/go-redis/v9 | v9.18.0 | Redis client for refresh token storage | Official Go Redis client, already in use |
| github.com/casbin/casbin/v2 | v2.135.0 | RBAC policy enforcement + caching | Industry standard Go RBAC, already in use |
| gorm.io/gorm | latest | ORM for User model changes | Already in use |

### No New Dependencies Required
All required libraries are already in the project.

**Verification commands:**
```bash
go list -m github.com/casbin/casbin/v2  # v2.135.0
go list -m github.com/redis/go-redis/v9  # v9.18.0
```

## Architecture Patterns

### Recommended Project Structure
```
models/
├── user.go              # ADD: Status field, Status constants
├── user_approval.go     # NEW: Approval record model
services/
├── refresh_token_svc.go # NEW: Refresh token management
├── user_service.go      # MODIFY: Add AssignRoleWithCacheInvalidation
middleware/
├── jwt.go               # MODIFY: Add Status check in TokenGenerator
routes/
├── auth.go              # MODIFY: Add /refresh-token endpoint, logout revoke
config/
├── config.go            # ADD: RefreshTokenConfig struct
```

### Pattern 1: User Status State Machine
**What:** User status transitions: `pending` → `approved` | `rejected` → (re-apply) → `pending`
**When to use:** Login verification, registration flow
**Example:**
```go
// models/user.go
type UserStatus string

const (
    UserStatusPending  UserStatus = "pending"
    UserStatusApproved UserStatus = "approved"
    UserStatusRejected UserStatus = "rejected"
)

type User struct {
    // ... existing fields ...
    Status UserStatus `gorm:"type:enum('pending','approved','rejected');default:'pending'" json:"status"`
}
```

### Pattern 2: Refresh Token Storage (Redis)
**What:** Store refresh tokens in Redis with structured key for granular revocation
**When to use:** Token refresh, logout, admin force logout
**Example:**
```go
// Redis key format: refresh_token:{userId}:{sessionId}
// sessionId = UUID v4

// Store
rdb.Set(ctx, "refresh_token:1:abc123-session", refreshTokenValue, 7*24*time.Hour)

// Revoke all for user
iter := rdb.Scan(ctx, 0, "refresh_token:1:*", 0).Iterator()
for iter.Next(ctx) {
    rdb.Del(ctx, iter.Val())
}

// Revoke specific session
rdb.Del(ctx, "refresh_token:1:abc123-session")
```

### Pattern 3: httpOnly Cookie with Secure Attributes
**What:** Set refresh token in cookie that JavaScript cannot access
**When to use:** Login response, token refresh response
**Example:**
```go
// Gin c.SetCookie parameters
c.SetCookie(
    "refresh_token",           // name
    tokenValue,                // value
    7*24*60*60,               // maxAge (seconds, 7 days)
    "/",                       // path
    "",                        // domain (empty = current)
    true,                      // secure (HTTPS only)
    true,                      // httpOnly (JavaScript cannot access)
)
// Note: SameSite is set via Gin v1.9+ SetSameSite method
c.Response.Header.Set("Set-Cookie", "refresh_token=xxx; Path=/; Secure; HttpOnly; SameSite=Strict")
```

### Pattern 4: Casbin Cache Invalidation on Role Change
**What:** Invalidate Casbin's internal policy cache when user's role changes
**When to use:** Admin changes user role, role assignment
**Example:**
```go
// services/casbin_service.go - already has GetEnforcer()
func (s *CasbinService) InvalidateCache() {
    s.enforcer.InvalidateCache()
}

// services/user_service.go - modified
func (s *UserService) AssignRoleWithCacheInvalidation(casbinSvc *CasbinService, userID, roleID uint) error {
    err := s.db.Model(&User{}).Where("id = ?", userID).Update("role_id", roleID).Error
    if err != nil {
        return err
    }
    casbinSvc.InvalidateCache()  // D-10: Force cache refresh
    return nil
}
```

### Pattern 5: Database Transaction for Race Condition Protection
**What:** Wrap multi-step approval logic in transaction
**When to use:** Admin approving/rejecting user registration
**Example:**
```go
// D-11: Race condition protection
err := s.db.Transaction(func(tx *gorm.DB) error {
    // Lock user row
    var user User
    if err := tx.Set("gorm:query_option", "FOR UPDATE").First(&user, userID).Error; err != nil {
        return err
    }
    // Check current status to prevent double approval
    if user.Status != UserStatusPending {
        return errors.New("user is not pending approval")
    }
    // Update status
    if err := tx.Model(&user).Update("status", UserStatusApproved).Error; err != nil {
        return err
    }
    // Create approval record
    record := &UserApprovalRecord{
        UserID:   userID,
        Action:   "approve",
        AdminID:  adminID,
        Reason:   reason,
    }
    return tx.Create(record).Error
})
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JWT generation | Custom JWT signing | appleboy/gin-jwt TokenGenerator | Already secure, handles expiry,claims |
| Refresh token storage | In-memory or database | Redis | Supports instant revocation, horizontal scaling |
| Session ID generation | Math.random | UUID v4 via github.com/google/uuid | Guaranteed uniqueness, industry standard |
| RBAC policy caching | Manual cache invalidation | Casbin InvalidateCache() | Built-in, thread-safe |
| Password hashing | MD5/SHA1 | bcrypt (Go stdlib) | Already used in project, salt built-in |

**Key insight:** The project already has all security primitives in place. This phase is about wiring them together correctly and adding the missing User Status check.

## Runtime State Inventory

> Skip - this phase is about adding new functionality, not renaming/refactoring existing named entities.

## Common Pitfalls

### Pitfall 1: Login Issues JWT Without Status Check
**What goes wrong:** User registers but immediately tries to login - they get a token before admin approval.
**Why it happens:** Login endpoint calls `jwtMiddleware.TokenGenerator()` without checking User.Status.
**How to avoid:** Add Status check in Login controller before TokenGenerator call:
```go
// In Login controller - MUST check Status first
if user.Status != UserStatusApproved {
    response.Error(c, 403, "account pending approval")
    return
}
```
**Warning signs:** Unapproved users can access authenticated endpoints.

### Pitfall 2: Refresh Token Stored in localStorage (XSS Risk)
**What goes wrong:** Refresh token in localStorage can be stolen via XSS.
**Why it happens:** Developer convenience - easier to read/write than cookies.
**How to avoid:** Use httpOnly cookie only (SESSION-01 requirement). Access token stays in memory/localStorage, refresh token MUST be in httpOnly cookie.
**Warning signs:** `localStorage.setItem('refreshToken', ...)` in any code.

### Pitfall 3: Casbin Cache Not Invalidated on Role Change
**What goes wrong:** User gets new role but permissions don't take effect until Casbin cache TTL expires.
**Why it happens:** Role assignment updates database but Casbin keeps stale policy in memory.
**How to avoid:** Call `enforcer.InvalidateCache()` immediately after role update (D-10).
**Warning signs:** Role changes take minutes to take effect.

### Pitfall 4: Refresh Token Not Revocable (Revocation Implemented Incorrectly)
**What goes wrong:** Logout doesn't actually invalidate refresh token - token still works.
**Why it happens:** Storing refresh token but not deleting on logout.
**How to avoid:** On logout: delete Redis key AND clear httpOnly cookie. Both must happen.
**Warning signs:** User logs out but can still get new access tokens with old refresh token cookie.

### Pitfall 5: JWT Timeout Too Long Without Refresh
**What goes wrong:** Long-lived JWT without working refresh = security risk + bad UX.
**Why it happens:** 24-hour JWT is long; without proper refresh, user stuck for 24h if token compromised.
**How to avoid:** Ensure Refresh Token mechanism (AUTH-03) is fully functional with httpOnly cookie.
**Warning signs:** `/refresh` endpoint returns error, cookie not being sent.

### Pitfall 6: Race Condition in Multi-Admin Approval
**What goes wrong:** Two admins approve same user simultaneously - user gets approved twice or inconsistent state.
**Why it happens:** No row locking or transaction around status check and update.
**How to avoid:** Use `db.Transaction()` with `FOR UPDATE` row lock (D-11).
**Warning signs:** Concurrent POST to approval endpoint succeed twice.

### Pitfall 7: Refresh Token Key Collision (Same User, Same Device)
**What goes wrong:** User logs in twice from same device - second login overwrites first refresh token.
**Why it happens:** Using only `refresh_token:{userId}` as key.
**How to avoid:** Use `refresh_token:{userId}:{sessionId}` key format with unique sessionId per login.
**Warning signs:** User's first session invalidated when second login occurs.

## Code Examples

### Login Flow with Status Check
```go
// controllers/auth_controller.go - Login method (MODIFIED)
func (ctrl *AuthController) Login(c *gin.Context) {
    var req struct {
        Email    string `json:"email" binding:"required,email"`
        Password string `json:"password" binding:"required"`
    }
    if err := c.ShouldBind(&req); err != nil {
        response.Error(c, 400, err.Error())
        return
    }

    user, err := ctrl.authService.Login(req.Email, req.Password)
    if err != nil {
        response.Error(c, 401, "invalid email or password")
        return
    }

    // AUTH-01: Check user status before issuing JWT
    if user.Status != models.UserStatusApproved {
        response.Error(c, 403, "account pending approval or rejected")
        return
    }

    // Generate JWT token (access token)
    token, expire, err := ctrl.jwtMiddleware.TokenGenerator(user)
    if err != nil {
        response.Error(c, 500, "failed to generate token")
        return
    }

    // Generate and store refresh token
    refreshToken, sessionId, err := ctrl.refreshTokenService.Generate(user.ID)
    if err != nil {
        response.Error(c, 500, "failed to generate refresh token")
        return
    }

    // Set httpOnly cookie (SESSION-01)
    c.SetCookie("refresh_token", refreshToken, 7*24*60*60, "/", "", true, true)
    // Note: SameSite=Strict set via response header

    response.Success(c, gin.H{
        "token":  token,
        "expire": expire.Format(time.RFC3339),
        "user":   user,
    })
}
```

### Refresh Token Service
```go
// services/refresh_token_service.go (NEW)
type RefreshTokenService struct {
    rdb *redis.Client
}

func NewRefreshTokenService(rdb *redis.Client) *RefreshTokenService {
    return &RefreshTokenService{rdb: rdb}
}

type RefreshTokenClaims struct {
    UserID    uint
    SessionID string
}

func (s *RefreshTokenService) Generate(userID uint) (token string, sessionID string, err error) {
    sessionID = uuid.New().String()
    token = uuid.New().String() // Or use crypto/rand for more security

    key := fmt.Sprintf("refresh_token:%d:%s", userID, sessionID)
    err = s.rdb.Set(ctx, key, token, 7*24*time.Hour).Err()
    return token, sessionID, err
}

func (s *RefreshTokenService) Validate(userID uint, sessionID, token string) bool {
    key := fmt.Sprintf("refresh_token:%d:%s", userID, sessionID)
    stored, err := s.rdb.Get(ctx, key).Result()
    return err == nil && stored == token
}

func (s *RefreshTokenService) Revoke(userID uint, sessionID string) error {
    key := fmt.Sprintf("refresh_token:%d:%s", userID, sessionID)
    return s.rdb.Del(ctx, key).Err()
}

func (s *RefreshTokenService) RevokeAllForUser(userID uint) error {
    pattern := fmt.Sprintf("refresh_token:%d:*", userID)
    iter := s.rdb.Scan(ctx, 0, pattern, 0).Iterator()
    for iter.Next(ctx) {
        s.rdb.Del(ctx, iter.Val())
    }
    return iter.Err()
}
```

### Logout with Token Revocation
```go
// controllers/auth_controller.go - Logout method (MODIFIED)
func (ctrl *AuthController) Logout(c *gin.Context) {
    userId := c.MustGet("userId").(uint)

    // Get session ID from request (should be sent by client or stored in claims)
    sessionID := c.GetHeader("X-Session-ID")

    // Revoke refresh token from Redis
    if sessionID != "" {
        ctrl.refreshTokenService.Revoke(userId, sessionID)
    }

    // Clear httpOnly cookie
    c.SetCookie("refresh_token", "", -1, "/", "", true, true)

    log.Printf("[AUDIT] User %d logged out, session %s revoked", userId, sessionID)
    response.Success(c, nil)
}
```

### Admin Force Logout (Revoke User's All Sessions)
```go
// controllers/admin_controller.go (NEW - belongs to Phase 12 but interface designed now)
func (ctrl *AdminController) ForceLogoutUser(c *gin.Context) {
    targetUserID, err := strconv.ParseUint(c.Param("userId"), 10, 32)
    if err != nil {
        response.Error(c, 400, "invalid user ID")
        return
    }

    // Revoke all refresh tokens for user
    if err := ctrl.refreshTokenService.RevokeAllForUser(uint(targetUserID)); err != nil {
        response.Error(c, 500, "failed to revoke sessions")
        return
    }

    log.Printf("[AUDIT] Admin force logged out user %d", targetUserID)
    response.Success(c, gin.H{"message": "all sessions revoked"})
}
```

### User Status Field in Model
```go
// models/user.go (MODIFIED)
type UserStatus string

const (
    UserStatusPending  UserStatus = "pending"
    UserStatusApproved UserStatus = "approved"
    UserStatusRejected UserStatus = "rejected"
)

type User struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Email     string         `gorm:"type:varchar(255);uniqueIndex;not null" json:"email"`
    Username  string         `gorm:"type:varchar(100);not null" json:"username"`
    Password  string         `gorm:"type:varchar(255);not null" json:"-"`
    Status    UserStatus     `gorm:"type:enum('pending','approved','rejected');default:'pending'" json:"status"`
    RoleID    uint           `gorm:"index" json:"roleId"`
    Role      Role           `gorm:"foreignKey:RoleID" json:"role"`
    IsActive  bool           `gorm:"default:true" json:"isActive"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### User Approval Record Model
```go
// models/user_approval.go (NEW)
type UserApprovalRecord struct {
    ID        uint      `gorm:"primaryKey" json:"id"`
    UserID    uint      `gorm:"index;not null" json:"userId"`
    Action    string    `gorm:"type:enum('approve','reject');not null" json:"action"` // approve or reject
    Reason    string    `gorm:"type:text" json:"reason"`                                // Required for rejection
    AdminID   uint      `gorm:"index;not null" json:"adminId"`
    CreatedAt time.Time `json:"createdAt"`
}

func (UserApprovalRecord) TableName() string {
    return "user_approval_records"
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| User registration = immediate login | Registration creates pending user, admin approves first | Phase 11 | Security control, prevents unauthorized access |
| JWT in localStorage | JWT in memory, Refresh Token in httpOnly cookie | Phase 11 | XSS cannot steal refresh token |
| JWT expires in 15 minutes | JWT expires in 24 hours + refresh token mechanism | Phase 11 | Better UX for long sessions |
| No token revocation | Redis-backed refresh token with revocation | Phase 11 | Admin can force logout, compromised token can be invalidated |
| Casbin policies cached forever | InvalidateCache() on role change | Phase 11 | Role changes take effect immediately |

**Deprecated/outdated:**
- Storing JWT in localStorage: Replaced by httpOnly cookie for refresh token
- No session tracking: Now each login has unique sessionId for granular revocation
- Implicit password reset: Now requires Status check on login (not reset flow itself)

## Open Questions

1. **Should refresh token be cryptographically signed instead of UUID?**
   - What we know: UUID v4 is used for session IDs, simple random string for token value
   - What's unclear: Whether token value needs HMAC signing to prevent tampering
   - Recommendation: Keep simple for now (UUID for token), if future compromise concerns arise, add HMAC

2. **Should session ID be derivable from JWT claims?**
   - What we know: sessionId stored in Redis key, not in JWT claims
   - What's unclear: If client loses cookie, how to invalidate old session?
   - Recommendation: Store sessionId in JWT claims for ability to revoke specific session even without sessionId in request

3. **SameSite cookie attribute compatibility?**
   - What we know: D-08 specifies SameSite=Strict
   - What's unclear: Some legacy browsers don't support SameSite
   - Recommendation: SameSite=Strict is fine for modern browsers (K8s dashboard target audience)

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Redis | Refresh token storage (SESSION-03) | Confirmed in config | 6379 (default) | Phase requires Redis - no fallback |
| MySQL | User model, approval records | Confirmed in config | 8.0 | None |
| Go 1.24+ | Runtime | Confirmed by project constraint | 1.24+ | None |

**Missing dependencies with no fallback:**
- None - all dependencies are already part of the project's infrastructure

**Missing dependencies with fallback:**
- None - Redis is already configured, no fallback needed for this phase

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None - uses existing test infrastructure |
| Quick run command | `go test ./services/... -run TestRefreshToken -v` |
| Full suite command | `go test ./... -short` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| AUTH-01 | Login rejects non-approved users | unit | `go test ./controllers/... -run TestLoginPendingUser -v` | N (new) |
| AUTH-02 | JWT expires in 24 hours | unit | `go test ./middleware/... -run TestJWTExpiry -v` | N (new) |
| AUTH-03 | Refresh token generation works | unit | `go test ./services/... -run TestRefreshTokenGenerate -v` | N (new) |
| SESSION-01 | httpOnly cookie set correctly | unit | `go test ./controllers/... -run TestRefreshCookie -v` | N (new) |
| SESSION-02 | Casbin cache invalidates on role change | unit | `go test ./services/... -run TestCasbinCacheInvalidation -v` | N (new) |
| SESSION-03 | Refresh token revocation works | unit | `go test ./services/... -run TestRefreshTokenRevoke -v` | N (new) |

### Sampling Rate
- **Per task commit:** Unit test for modified function
- **Per wave merge:** `go test ./services/... ./controllers/... -short`
- **Phase gate:** Full suite green before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `services/refresh_token_service_test.go` — covers AUTH-03, SESSION-03
- [ ] `services/user_service_test.go` — covers SESSION-02 (cache invalidation)
- [ ] `controllers/auth_controller_test.go` — covers AUTH-01, SESSION-01
- [ ] `middleware/jwt_test.go` — covers AUTH-02

*(If no gaps: "None — existing test infrastructure covers all phase requirements")*

## Sources

### Primary (HIGH confidence)
- Existing code: `middleware/jwt.go` — gin-jwt v2 integration pattern
- Existing code: `services/casbin_service.go` — Casbin Enforcer usage
- Existing code: `models/user.go` — User model structure
- Existing code: `config/config.go` — JWTConfig structure
- Go standard library: `crypto/bcrypt`, `crypto/rand` documentation

### Secondary (MEDIUM confidence)
- GORM documentation: `gorm.io/docs` — AutoMigrate, Transaction patterns
- Redis go-redis/v9 documentation: `github.com/redis/go-redis/v9` — Redis key patterns
- Casbin v2 documentation: `casbin.org/docs` — InvalidateCache()

### Tertiary (LOW confidence)
- Appleboy gin-jwt refresh token: Web search not available, relied on training knowledge and existing code patterns

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - all libraries already in project, verified versions
- Architecture: HIGH - patterns based on existing codebase conventions
- Pitfalls: MEDIUM - common JWT/auth pitfalls, some from STATE.md accumulated context

**Research date:** 2026-04-28
**Valid until:** 2026-05-28 (30 days for stable phase)
