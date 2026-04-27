---
status: complete
phase: 01-foundation-auth
source:
  - 01-01-SUMMARY.md
  - 01-02-SUMMARY.md
  - 01-03-SUMMARY.md
  - 01-04-SUMMARY.md
  - 01-05-SUMMARY.md
  - 01-06-SUMMARY.md
started: 2026-04-21T19:00:00+08:00
updated: 2026-04-21T19:15:00+08:00
---

## Current Test

number: 12
name: API Health Check
expected: |
  curl http://localhost:8080/health returns {"code":0,"message":"success","data":{"status":"ok"}}
awaiting: user response

## Tests

### 1. Cold Start Smoke Test
expected: Kill any running server. Start MySQL Docker, then start backend and frontend. Server boots without errors, health check returns success, frontend loads.
result: pass

### 2. User Registration
expected: Open browser at localhost:5173, click "注册账号", fill in email/username/password, submit. Shows success message and redirects to login page.
result: pass

### 3. User Login
expected: On login page, enter registered email and password, click "登录". Redirects to dashboard page with welcome message and statistic cards.
result: pass

### 4. Login State Persistence
expected: After login, refresh the browser page. User stays on dashboard (not redirected to login). User info shows in header.
result: pass

### 5. Logout
expected: Click user avatar in top-right header, dropdown shows "退出登录". Click it, redirects to login page. Accessing dashboard URL directly also redirects to login.
result: pass

### 6. Sidebar Navigation
expected: Left sidebar shows "SOM-Platform" branding, dark theme. Has clickable menu items. Click collapse button, sidebar shrinks to icon-only mode. Click again to expand. Header shows user info.
result: pass

### 7. Responsive Layout
expected: Resize browser window to mobile width. Sidebar auto-collapses. Content area adjusts. Layout remains usable.
result: pass

### 8. Login Error Handling
expected: On login page, enter wrong password. Shows red error message "invalid email or password". Does not crash.
result: pass

### 9. Registration Validation
expected: On register page, try submitting with empty fields or invalid email. Form shows validation errors (e.g., "请输入邮箱", "请输入有效邮箱").
result: pass

### 10. Password Reset Page
expected: Click "忘记密码" on login page. Shows email input form. Enter email and submit. Shows success message about reset link.
result: pass

### 11. Dashboard Statistics Cards
expected: Dashboard shows 4 statistic cards (在线用户, 活跃角色, 审计日志, 监控节点) in a responsive grid. Shows "系统状态" section below.
result: pass

### 12. API Health Check
expected: curl http://localhost:8080/health returns {"code":0,"message":"success","data":{"status":"ok"}}
result: pass

### 13. API Unified Response Format
expected: All API endpoints (register, login, menus, users) return JSON with {code, message, data} structure.
result: pass

## Summary

total: 13
passed: 13
issues: 1 (fixed, confirmed)
pending: 0
skipped: 0

## Gaps

- truth: "After login, refreshing the page should keep user on dashboard with session restored"
  status: fixed
  reason: "User reported: 会跳转登录页面. ProtectedRoute was checking auth state before zustand persist completed rehydration from localStorage."
  severity: major
  test: 4
  artifacts:
    - frontend/src/stores/authStore.ts
    - frontend/src/components/ProtectedRoute.tsx
  fix: "Added onFinishHydration() callback + hasHydrated() check to wait for persist rehydration before evaluating auth state"
  needs_retest: false
