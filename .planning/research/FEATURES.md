# Feature Landscape: v1.4 用户管理 UI 改进

**Domain:** Admin Dashboard - User Management Module
**Researched:** 2026-04-29
**Confidence:** MEDIUM (based on codebase analysis + established Ant Design UI patterns)

> Note: WebSearch/WebFetch verification unavailable at research time. Findings are based on established UI patterns for Ant Design-based admin dashboards and existing codebase patterns.

## Executive Summary

v1.4 adds four UI improvements to the existing user management module:
1. Full user list (all statuses, not just pending)
2. Role assignment dialog for each user
3. Status badges (color-coded approved/rejected/pending)
4. Approval history display (who approved/rejected, when, reason if rejected)

All features build on existing backend infrastructure (UserService, UserApprovalRecord model, AssignRoleWithCacheInvalidation). No new backend services required for most features.

---

## Table Stakes Features

Features users expect in any admin user management interface. Missing = incomplete.

### 1. Full User List Display

| Aspect | Pattern | Complexity | Notes |
|--------|---------|------------|-------|
| List all users | Table with pagination | Low | Uses existing `GET /users` endpoint with `?status=` filter |
| Filter by status | Tabs or dropdown | Low | pending / approved / rejected / all |
| Sort options | Column click to sort | Low | Sort by email, username, createdAt, status |
| Refresh | Manual refresh button | Low | TanStack Query `refetch()` |

**Existing Backend:** `UserService.List()` already supports `?status=` filter (D-14)
**Frontend Hook Pattern:** Similar to `usePendingUsers`, create `useUsers` with status filter

### 2. Status Badges

| Status | Color | Ant Design Component | Implementation |
|--------|-------|---------------------|----------------|
| approved | Green | `<Badge status="success">` | `status === 'approved'` |
| rejected | Red | `<Badge status="error">` | `status === 'rejected'` |
| pending | Yellow/Gold | `<Badge status="warning">` | `status === 'pending'` |

**Example column definition:**
```tsx
{
  title: '状态',
  dataIndex: 'status',
  key: 'status',
  render: (status: string) => {
    const map: Record<string, { color: string; text: string }> = {
      approved: { color: 'green', text: '已批准' },
      rejected: { color: 'red', text: '已拒绝' },
      pending: { color: 'gold', text: '待审批' },
    };
    const { color, text } = map[status] || { color: 'default', text: status };
    return <Badge color={color} text={text} />;
  },
}
```

**Complexity:** Low - single column addition

### 3. Role Assignment Dialog

| Aspect | Pattern | Complexity | Notes |
|--------|---------|------------|-------|
| Trigger | "授权角色" button per row | Low | Opens modal |
| Dialog content | Select dropdown with role options | Low | Need `GET /roles` endpoint |
| Current role | Displayed as default selection | Low | Pre-populate Select |
| Confirmation | Modal confirm/cancel | Low | Ant Design Modal |
| Feedback | Success/error message | Low | `message.success/error` |

**Dialog UX Flow:**
1. Admin clicks "授权角色" button
2. Modal opens showing user's current role (if any)
3. Dropdown lists all available roles
4. Admin selects new role, clicks confirm
5. API call to `POST /users/assign-role`
6. Success: close modal, show success message, refresh list
7. Error: show error message, keep modal open

**Required Backend Addition:**
- `GET /roles` endpoint (list all roles for dropdown)
- Currently no role listing API exists

**Dialog State Structure:**
```tsx
interface RoleAssignmentState {
  open: boolean;
  userId: number | null;
  currentRoleId: number | null;
  selectedRoleId: number | null;
}
```

### 4. Approval History Display

| Aspect | Pattern | Complexity | Notes |
|--------|---------|------------|-------|
| Location | Expandable row or Drawer | Medium | Drawer less disruptive for detailed content |
| Content | Timeline with action, actor, time, reason | Medium | Link to UserApprovalRecord |
| Empty state | "无审批记录" message | Low | Handle no history case |
| Access | Click user row to expand OR separate "审批历史" button | Medium | Choose based on UX preference |

**Approval Record Fields:**
- `action`: "approve" or "reject"
- `adminId`: Who performed action (need to join with User to show username)
- `createdAt`: When action occurred
- `reason`: Rejection reason (if reject, show; if approve, typically null/empty)

**Required Backend Addition:**
- `GET /users/:id/approval-records` endpoint
- Currently no approval history API exists

---

## Differentiators

Features that exceed expectations but are not required.

### 5. Real-time Status Update

| Aspect | Implementation | Complexity |
|--------|----------------|------------|
| SSE for status changes | Subscribe to user status changes | High |
| Optimistic updates | Update UI immediately, rollback on error | Medium |

**Verdict:** Defer to v2. Polling with TanStack Query is sufficient for 50-200 user scale.

### 6. Batch Role Assignment

| Aspect | Implementation | Complexity |
|--------|----------------|------------|
| Checkbox selection | Table with row selection | Medium |
| Batch action dropdown | Apply same role to multiple users | Medium |

**Verdict:** Already listed in v1.4 deferred items (BULK-01). Low priority since v1.4 MVP is single-user role assignment.

### 7. Role Change Audit Log

| Aspect | Implementation | Complexity |
|--------|----------------|------------|
| Track all role changes | Separate RoleChangeLog model | Medium |
| Display in user detail | Timeline of role assignments | Medium |

**Verdict:** Defer. Current UserApprovalRecord handles registration approval. Role reassignment tracking is nice-to-have.

---

## Anti-Features

Features explicitly NOT building for v1.4.

| Anti-Feature | Why Avoid | Instead |
|-------------|-----------|---------|
| Inline role editing (without modal) | No confirmation step, too risky | Modal dialog |
| User deletion | Not in v1.4 scope, data safety concern | Defer to later phase |
| LDAP sync | Not implemented yet | Waiting on LDAP-01 |
| Bulk operations | BULK-01 deferred, adds complexity | Single-user flow first |

---

## Feature Dependencies

```
Role Assignment Dialog
├── GET /roles (new endpoint needed)
├── GET /users/:id (existing)
└── POST /users/assign-role (existing)

Status Badges
└── GET /users (existing, already returns status)

Approval History
├── GET /users/:id/approval-records (new endpoint needed)
└── UserApprovalRecord model (existing)
```

---

## MVP Recommendation

**Priority Order:**
1. **Status Badges** - Simplest, highest visual impact, uses existing API
2. **Full User List** - Core requirement, uses existing filtered endpoint
3. **Role Assignment Dialog** - Requires new GET /roles endpoint, moderate complexity
4. **Approval History** - Requires new approval-records endpoint, expandable row pattern

**Defer:**
- Batch role assignment (BULK-01)
- Real-time updates (SSE)
- Role change audit log

**Implementation Notes:**
- Use existing `usePendingUsers` pattern to create `useUsers` hook with status filter
- Role dropdown needs dedicated `useRoles` hook
- Approval history needs dedicated `useUserApprovalRecords` hook
- Consider Drawer component for approval history (cleaner than expandable row for detailed content)

---

## Existing Backend Inventory

| Endpoint | Status | Notes |
|----------|--------|-------|
| `GET /users?status=` | Exists | D-14: status filter supported |
| `GET /users/:id` | Exists | Returns user with Role preload |
| `POST /users/assign-role` | Exists | Uses AssignRoleWithCacheInvalidation |
| `GET /pending-users` | Exists | Returns pending-only users |
| `POST /pending-users/:id/approve` | Exists | Creates UserApprovalRecord |
| `POST /pending-users/:id/reject` | Exists | Creates UserApprovalRecord with reason |
| `GET /roles` | **Missing** | Need to create for role dropdown |
| `GET /users/:id/approval-records` | **Missing** | Need to create for history display |

---

## Sources

- Ant Design Badge component patterns (established, not web-verified)
- Ant Design Modal component patterns (established, not web-verified)
- Ant Design Drawer component patterns (established, not web-verified)
- Existing codebase patterns from PendingUsersPage.tsx
- Existing UserService methods in services/user_service.go

---

*Feature research for: User Management UI Improvements v1.4*
*Researched: 2026-04-29*
