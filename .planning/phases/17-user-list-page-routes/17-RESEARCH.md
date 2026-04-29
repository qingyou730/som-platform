# Phase 17: User List Page & Routes - Research

**Researched:** 2026-04-29
**Domain:** React frontend integration, Ant Design Tabs/Table, React Router routing, TanStack Query
**Confidence:** HIGH

## Summary

Phase 17 integrates the user list page using Phase 16's hooks and components. The backend already returns `role` nested objects via GORM Preload. Frontend needs: new `UsersPage.tsx` with Tabs filtering + Table, redirect `PendingUsersPage.tsx`, route registration, and navigation menu update.

**Primary recommendation:** Follow existing `PendingUsersPage.tsx` Table pattern but add Ant Design Tabs for status filtering. Use Phase 16 components directly (`UserStatusBadge`, `RoleAssignmentModal`, `ApprovalHistoryDrawer`).

## User Constraints (from CONTEXT.md)

### Locked Decisions

**Navigation & Routes (D-31 ~ D-33):**
- Two menu entries preserved: "用户审批" (`/operations/pending-users`) and "用户管理" (`/operations/users`)
- PendingUsersPage becomes `<Navigate to="/operations/users" replace />`
- New route path: `/operations/users`

**Page Default State (D-34):**
- Default Tab = All (status=undefined)
- Tab options: All / Pending / Approved / Rejected

**Data Model Extension (D-35):**
- Backend GET /users returns `roleId` + `role` nested object
- Already implemented: `services/user_service.go` List() uses `Preload("Role")`

### Phase 16 Inherited (reuse directly)
- **D-27:** `UserStatusBadge` — props `status: 'pending' | 'approved' | 'rejected'`
- **D-28:** `RoleAssignmentModal` — props `user, roles, open, onClose, onSuccess`
- **D-29:** `ApprovalHistoryDrawer` — props `userId, open, onClose`
- **D-30:** `useAssignRole` — invalidates `['users']` + `['pending-users']`

### Deferred Ideas (OUT OF SCOPE)
- User deletion — v1.4 out of scope
- Batch role assignment — v2 (BULK-01)
- LDAP authentication — v2 (LDAP-01)
- Email notifications — v2 (EMAIL-01/02)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| USER-LIST-01 | View all users in paginated list (not just pending) | `useUsers` hook with pagination, UsersPage Table |
| USER-LIST-02 | Filter by status tabs: All / Pending / Approved / Rejected | Ant Design Tabs component, `status` param to `useUsers` |
| USER-STATUS-01 | Color-coded status badge per row | Phase 16 `UserStatusBadge` component |
| ROLE-ASSIGN-01 | Authorize Role action button per row | Phase 16 `RoleAssignmentModal` component |
| ROLE-ASSIGN-02 | Role assignment modal with Select dropdown, pre-select current role | Phase 16 `useRoles` hook + `RoleAssignmentModal` |
| APPROVAL-HIST-01 | View approval history via Drawer | Phase 16 `ApprovalHistoryDrawer` component |
| APPROVAL-HIST-02 | Approval records preserved, never deleted | Backend `services/user_service.go` RejectUser/ApproveUser only CREATE records, never DELETE |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.x | UI framework | Project locked |
| TanStack Query | v5.x | Data fetching/caching | Project standard |
| Ant Design | v5.x | UI components | Project standard (Tabs, Table, Modal, Drawer) |
| TailwindCSS | 4.x | Styling | Project locked |
| React Router | v7.x | Routing | Project standard |

### No New Dependencies Required
All required libraries already in project.

## Architecture Patterns

### Recommended Project Structure
```
frontend/src/
├── pages/Operations/
│   └── UsersPage.tsx           # NEW: complete user list with tabs + table
└── pages/Operations/
    └── PendingUsersPage.tsx    # MODIFY: becomes Navigate redirect
```

### Pattern 1: Ant Design Tabs + Table Integration
**What:** Use Tabs for status filtering, Table for user list display
**When to use:** When need to filter a list by categorical status
**Example:**
```typescript
// Source: Ant Design Tabs + Phase 16 hooks
import { Tabs, Table } from 'antd';
import { useUsers } from '../hooks/useUsers';
import { useRoles } from '../hooks/useRoles';
import { StatusBadge } from '../components/UserStatusBadge';
import { RoleAssignmentModal } from '../components/RoleAssignmentModal';
import { ApprovalHistoryDrawer } from '../components/ApprovalHistoryDrawer';

const { Tab } = Tabs;

export default function UsersPage() {
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [historyUserId, setHistoryUserId] = useState<number | null>(null);

  const status = activeTab === 'all' ? undefined : activeTab;
  const { users, total, isLoading } = useUsers({ status, page, pageSize });
  const { roles } = useRoles();

  const columns = [
    { title: 'Email', dataIndex: 'email' },
    { title: '用户名', dataIndex: 'username' },
    {
      title: '状态',
      dataIndex: 'status',
      render: (status: string) => <StatusBadge status={status} />
    },
    {
      title: '操作',
      render: (_: any, record: User) => (
        <>
          <Button onClick={() => setSelectedUser(record)}>授权角色</Button>
          <Button onClick={() => setHistoryUserId(record.id)}>审批历史</Button>
        </>
      )
    }
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">用户管理</h1>
      <Tabs activeKey={activeTab} onChange={k => { setActiveTab(k as any); setPage(1); }}>
        <TabPane key="all" tab="全部" />
        <TabPane key="pending" tab="待审批" />
        <TabPane key="approved" tab="已通过" />
        <TabPane key="rejected" tab="已拒绝" />
      </Tabs>
      <Table
        columns={columns}
        dataSource={users}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page, pageSize, total,
          onChange: (p, ps) => { setPage(p); setPageSize(ps); }
        }}
      />
      {selectedUser && (
        <RoleAssignmentModal
          user={selectedUser}
          roles={roles}
          open={!!selectedUser}
          onClose={() => setSelectedUser(null)}
          onSuccess={() => setSelectedUser(null)}
        />
      )}
      {historyUserId && (
        <ApprovalHistoryDrawer
          userId={historyUserId}
          open={!!historyUserId}
          onClose={() => setHistoryUserId(null)}
        />
      )}
    </div>
  );
}
```

### Pattern 2: PendingUsersPage as Redirect
**What:** Replace page content with Navigate component
**When to use:** When preserving URL but delegating to another route
**Example:**
```typescript
// Source: React Router v7 Navigate
import { Navigate } from 'react-router-dom';

export default function PendingUsersPage() {
  return <Navigate to="/operations/users" replace />;
}
```

### Anti-Patterns to Avoid
- **Creating new hooks instead of using Phase 16 hooks:** Reuse `useUsers`, `useRoles`, `useAssignRole`, `useApprovalHistory`
- **Creating new components instead of using Phase 16 components:** Reuse `UserStatusBadge`, `RoleAssignmentModal`, `ApprovalHistoryDrawer`
- **Hardcoding status values:** Use `activeTab` mapping to API `status` param

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| User list with status filter | Custom fetch logic | `useUsers({ status })` hook | Already implemented in Phase 16 |
| Role list for dropdown | Inline API call | `useRoles()` hook | Already implemented in Phase 16 |
| Role assignment | Custom mutation | `useAssignRole()` hook | Already implemented with cache invalidation |
| Approval history | Custom API call | `useApprovalHistory(userId)` hook | Already implemented in Phase 16 |
| Status badge styling | Inline Tag with colors | `<StatusBadge status={status} />` | Phase 16 component with Tailwind mapping |

## Common Pitfalls

### Pitfall 1: Tab Change Does Not Reset Page to 1
**What goes wrong:** Switching tabs keeps current page number, causing empty results if new tab has fewer pages
**Why it happens:** `page` state not reset when `activeTab` changes
**How to avoid:** Call `setPage(1)` in `onChange` handler when switching tabs

### Pitfall 2: Selected User Not Refreshed After Role Assignment
**What goes wrong:** RoleAssignmentModal shows stale user role after assignment
**Why it happens:** `selectedUser` state holds old `user.role` object
**How to avoid:** `onSuccess` callback should refetch users OR close modal and let table refresh via query invalidation

### Pitfall 3: Missing Type Extension for User.status
**What goes wrong:** TypeScript error when using `status` field on User
**Why it happens:** `useUsers.ts` User interface missing `status` field
**How to avoid:** Verify User interface includes `status: string` (already present in useUsers.ts)

### Pitfall 4: Missing Menu Item in Fallback
**What goes wrong:** Menu doesn't show "用户管理" when API fails
**Why it happens:** MainLayout.tsx fallback menu array doesn't include new item
**How to avoid:** Add `/operations/users` to fallback hardcoded operations menu children

## Code Examples

### Backend: UserService.List() with Role Preload
```go
// Source: services/user_service.go (already implemented)
func (s *UserService) List(page, pageSize int, status string) ([]models.User, int64, error) {
  var users []models.User
  var total int64
  query := s.db.Model(&models.User{})
  if status != "" {
    query = query.Where("status = ?", status)
  }
  query.Count(&total)
  query.Preload("Role").Offset((page - 1) * pageSize).Limit(pageSize).Find(&users)
  return users, total, nil
}
```

### Frontend: useUsers Hook Interface (already implemented)
```typescript
// Source: frontend/src/hooks/useUsers.ts (already exists)
interface UseUsersOptions {
  status?: 'pending' | 'approved' | 'rejected';
  page?: number;
  pageSize?: number;
}

export function useUsers({ status, page = 1, pageSize = 20 }: UseUsersOptions = {}) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['users', { status, page, pageSize }],
    queryFn: () => apiClient.get('/users', { params: { status, page, pageSize } }).then(r => r.data.data),
    staleTime: 1 * 60 * 1000,
  });
  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}
```

### User Type with Role (already defined)
```typescript
// Source: frontend/src/types/index.ts
export interface User {
  id: number;
  email: string;
  username: string;
  roleId: number;
  role?: Role;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| PendingUsersPage only shows pending users | UsersPage shows all users with tab filtering | Phase 17 | Complete user management view |
| PendingUsersPage contains approve/reject actions | UsersPage shows role assignment + history | Phase 17 | Shift from approval to management |

## Open Questions

1. **Role pre-selection in modal**
   - What we know: `RoleAssignmentModal` uses `form.setFieldsValue({ roleId: user.roleId })`
   - What's unclear: Whether `user.roleId` is always present when modal opens
   - Recommendation: The backend `List()` already Preloads Role, so `user.role` should be populated

2. **Menu API vs Hardcoded fallback**
   - What we know: MainLayout tries API first, falls back to hardcoded array
   - What's unclear: Whether menu items should be added to API or just hardcoded
   - Recommendation: Add to both — hardcoded for fallback (immediate), API for persistence (future)

## Environment Availability

Step 2.6: SKIPPED (no external dependencies - pure frontend integration using existing project dependencies)

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` (backend), React Testing Library (frontend) |
| Config file | None — existing test infrastructure |
| Quick run command | `go test ./... -run TestUser` (backend) |
| Full suite command | `go test ./...` (backend) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| USER-LIST-01 | All users shown in paginated table | Unit | `grep -l "UsersPage" frontend/src/pages/Operations/` | Yes |
| USER-LIST-02 | Tabs filter user list by status | Unit | `grep -l "TabPane.*pending" frontend/src/pages/Operations/UsersPage.tsx` | No - NEW |
| USER-STATUS-01 | StatusBadge renders correct color | Unit | `grep "StatusBadge" frontend/src/pages/Operations/UsersPage.tsx` | Yes |
| ROLE-ASSIGN-01 | RoleAssignmentModal opens on button click | Unit | `grep "RoleAssignmentModal" frontend/src/pages/Operations/UsersPage.tsx` | Yes |
| APPROVAL-HIST-01 | ApprovalHistoryDrawer opens on button click | Unit | `grep "ApprovalHistoryDrawer" frontend/src/pages/Operations/UsersPage.tsx` | Yes |
| APPROVAL-HIST-02 | Approval records not deleted on status change | Unit | `grep -E "Delete|Remove" services/user_service.go | grep approval` | N/A |

### Sampling Rate
- **Per task commit:** Backend: `go test ./services/... -run TestUser -v` | Frontend: manual review
- **Per wave merge:** `go test ./...` + `cd frontend && npm test`
- **Phase gate:** All tests green before `/gsd:verify-work`

### Wave 0 Gaps
- None — existing test infrastructure covers phase requirements

## Sources

### Primary (HIGH confidence)
- `frontend/src/pages/Operations/PendingUsersPage.tsx` - Table pattern + operation column
- `frontend/src/hooks/useUsers.ts` - Phase 16 hook with status filter
- `frontend/src/components/UserStatusBadge.tsx` - Phase 16 status badge component
- `frontend/src/components/RoleAssignmentModal.tsx` - Phase 16 modal component
- `frontend/src/components/ApprovalHistoryDrawer.tsx` - Phase 16 drawer component
- `frontend/src/hooks/useRoles.ts` - Phase 16 roles hook
- `frontend/src/hooks/useAssignRole.ts` - Phase 16 mutation hook
- `frontend/src/hooks/useApprovalHistory.ts` - Phase 16 approval history hook
- `services/user_service.go` - Backend already Preloads Role in List()
- `controllers/user_controller.go` - Backend List() handler

### Secondary (MEDIUM confidence)
- `frontend/src/types/index.ts` - User/Role type definitions
- `.planning/phases/16-frontend-hooks-components/16-CONTEXT.md` - Phase 16 decisions
- `.planning/phases/16-frontend-hooks-components/16-RESEARCH.md` - Phase 16 research

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - all libraries are project-standard, no new dependencies
- Architecture: HIGH - follows existing patterns (PendingUsersPage, Phase 16 hooks/components)
- Pitfalls: HIGH - identified from existing patterns and Phase 16 decisions

**Research date:** 2026-04-29
**Valid until:** 2026-05-29 (30 days - stable domain, React/Ant Design patterns established)
