---
status: complete
phase: 11-auth-foundation-data-models
source: [11-01-SUMMARY.md, 11-02-SUMMARY.md]
started: 2026-04-28T15:54:00+08:00
updated: 2026-04-28T16:13:00+08:00
---

## Current Test

[testing complete]

## Tests

### 1. Cold Start Smoke Test
expected: |
  Kill any running server. Start MySQL, Redis, then start backend. Server boots without errors, health check returns {"code":0,"message":"success","data":{"status":"ok"}}
result: pass

### 2. Login with Pending User (Status=pending)
expected: |
  POST /api/auth/login with a user whose Status=="pending" returns {"code":403,"message":"account pending approval or rejected"} — no JWT issued
result: pass

### 3. Login with Approved User
expected: |
  POST /api/auth/login with Status=="approved" user returns JWT in body AND httpOnly refresh_token cookie is set. Response: {"code":0,"message":"success","data":{"token":"<jwt>"}}
result: pass

### 4. Refresh Token Rotation
expected: |
  POST /api/auth/refresh-token (with valid httpOnly cookie) returns new JWT in body and issues a new refresh token cookie. Old token is revoked from Redis.
result: pass

### 5. Logout Clears Session
expected: |
  DELETE /api/auth/logout clears the httpOnly refresh_token cookie and removes token from Redis.
result: pass

### 6. Admin Force Logout User
expected: |
  DELETE /api/admin/users/:userId/sessions (as admin) revokes all refresh tokens for that user in Redis. Subsequent refresh attempts fail.
result: pass

## Summary

total: 6
passed: 5
issues: 0
pending: 1
skipped: 0

## Gaps

- truth: "admin 路由缺少 JWT 中间件，导致 ExtractClaims 返回空"
  status: fixed
  reason: "routes/router.go admin 路由组没有先经过 jwtMiddleware.MiddlewareFunc()，添加后修复"
  severity: blocker
  test: 6
  artifacts: [routes/router.go]
  fix: "已在 router.go admin 路由组添加 jwtMiddleware.MiddlewareFunc()"

- truth: "RefreshToken 应该轮换 refresh token：撤销旧 token、生成新 token、设置新 cookie"
  status: fixed
  reason: "controllers/auth_controller.go RefreshToken 方法已添加 Revoke + Generate + setRefreshTokenCookie"
  severity: major
  test: 4
  artifacts: [controllers/auth_controller.go]
  fix: "已在 RefreshToken 方法中添加 Revoke 撤销旧 token、Generate 生成新 token、setRefreshTokenCookie 设置新 cookie"
