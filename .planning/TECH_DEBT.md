# Technical Debt & Lessons Learned

## Bug Record

### 2026-04-28: JWT IdentityKey Casing Mismatch

**Problem:**
- JWT `IdentityKey` set to `"userId"` (lowercase 'i')
- K8s controller used `ctx.Get("userID")` (uppercase 'ID')
- Token validation passed but user lookup failed → 401 Unauthorized

**Root Cause:**
- Inconsistent use of `userId` vs `userID` across controllers
- `auth_controller.go` and other controllers used correct `ctx.Get("userId")`
- Only `k8s_controller.go` had the typo (uppercase)

**Files Fixed:**
- `controllers/k8s_controller.go`: Line 52, 104 - `ctx.Get("userID")` → `ctx.Get("userId")`

**Lesson:**
- Establish naming convention for JWT claims: use `userId` (camelCase, lowercase 'i')
- Add lint rule or code template to catch this mismatch
- When using Gin-JWT, always use the same casing as `IdentityKey`

**Prevention:**
- Create a shared constant for the claim key
- Add test to verify JWT middleware correctly sets userId in context

---

## Conventions

| Item | Convention | Rationale |
|------|------------|------------|
| JWT user claim | `userId` (camelCase) | Matches Gin-JWT IdentityKey |
| Go context getter | `ctx.Get("userId")` | Must match IdentityKey exactly |
| Axios error handling | Return empty data for "no cluster configured" | UX: avoid red errors for expected empty states |
| validateStatus | Only use for specific routes that need 404 suppression | Don't blanket-apply to all requests |
