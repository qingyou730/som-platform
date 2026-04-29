# Phase 16: Frontend Hooks & Components - Research

**Researched:** 2026-04-29
**Domain:** React TanStack Query hooks, Ant Design components, TailwindCSS
**Confidence:** HIGH

## Summary

Phase 16 delivers user management UI hooks and reusable components for Phase 17 integration. The phase implements four TanStack Query hooks (`useRoles`, `useUsers`, `useApprovalHistory`, `useAssignRole`) following existing patterns, plus three UI components (`StatusBadge`, `RoleAssignmentModal`, `ApprovalHistoryDrawer`). All decisions are locked via CONTEXT.md; no alternatives need research.

**Primary recommendation:** Follow existing `useAnnouncementsAdmin.ts` hook pattern exactly, use Ant Design Modal/Drawer + Form/Select for components, and apply Tailwind color mappings as specified in D-27.

## User Constraints (from CONTEXT.md)

### Locked Decisions

**Hook API Design (D-20 ~ D-23):**
- `useUsers({ status, page, pageSize })` — options object with status filter (`pending` | `approved` | `rejected` | undefined) and pagination
- `useRoles()` — no params, calls `GET /roles?isActive=true` for active roles only
- `useApprovalHistory(userId)` — calls `GET /users/:id/approval-records`, userId as number param
- `useAssignRole()` — mutation hook for `POST/PUT /users/:id/role`

**Cache Strategy (D-24 ~ D-26):**
- `useRoles`: `staleTime: Infinity` — roles rarely change
- `useUsers`: `staleTime: 1min` — balance performance and freshness
- `useApprovalHistory`: `staleTime: 30s` — small dataset, fast response

**Component Design (D-27 ~ D-29):**
- `StatusBadge`: File `frontend/src/components/UserStatusBadge.tsx`, props `status: 'pending' | 'approved' | 'rejected'`, Ant Design Tag + Tailwind colors
- `RoleAssignmentModal`: File `frontend/src/components/RoleAssignmentModal.tsx`, props `user: User, roles: Role[], open: boolean, onClose: () => void, onSuccess: () => void`, internal Form/Select, defaultValue = user.roleId
- `ApprovalHistoryDrawer`: File `frontend/src/components/ApprovalHistoryDrawer.tsx`, props `userId: number, open: boolean, onClose: () => void`, uses `useApprovalHistory`, fields: action + admin.username + createdAt + reason

**Query Invalidation (D-30):**
- `useAssignRole` onSuccess: invalidate `['users']` and `['pending-users']`, NOT `['roles']`

### Deferred Ideas (OUT OF SCOPE)
- User list page integration (Phase 17)
- Navigation menu config (Phase 17)
- Status tab filtering logic (Phase 17)

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| USER-STATUS-01 | Color-coded status badge (approved=green, rejected=red, pending=yellow) | `StatusBadge` component with Tailwind color contract |
| ROLE-ASSIGN-01 | "Authorize Role" action button opens role assignment modal | `RoleAssignmentModal` component with onSuccess callback |
| ROLE-ASSIGN-02 | Role assignment modal displays role Select dropdown, pre-selects current role, confirms via API | `useRoles` hook populates Select, `useAssignRole` mutation |
| APPROVAL-HIST-01 | View approval history via side Drawer (action/admin/time/reason) | `ApprovalHistoryDrawer` + `useApprovalHistory` hook |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.x | UI framework | Project locked |
| TanStack Query | v5.x | Data fetching/caching | Project standard for API hooks |
| Ant Design | v5.x | UI components | Project standard (Modal, Drawer, Tag, Select, Form) |
| TailwindCSS | 4.x | Styling | Project locked |

### No New Dependencies Required
This phase uses only existing project dependencies.

## Architecture Patterns

### Recommended Project Structure
```
frontend/src/
├── hooks/
│   ├── useUsers.ts          # NEW: paginated users with status filter
│   ├── useRoles.ts          # NEW: active roles list
│   ├── useApprovalHistory.ts # NEW: single user approval records
│   └── useAssignRole.ts     # NEW: mutation hook for role assignment
├── components/
│   ├── UserStatusBadge.tsx  # NEW: status color badge
│   ├── RoleAssignmentModal.tsx # NEW: role assignment modal
│   └── ApprovalHistoryDrawer.tsx # NEW: approval history drawer
```

### Pattern 1: TanStack Query Hook with Options Object
**What:** Query hook accepting options object for flexible parameters
**When to use:** When hook needs multiple optional parameters (status filter + pagination)
**Example:**
```typescript
// Source: useAnnouncementsAdmin.ts + D-20
export function useUsers({ status, page = 1, pageSize = 20 }: UseUsersOptions) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['users', { status, page, pageSize }],
    queryFn: () => apiClient.get('/users', { params: { status, page, pageSize } }).then(r => r.data.data),
  });
  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}
```

### Pattern 2: Mutation Hook with Query Invalidation
**What:** useMutation with onSuccess triggering query invalidation
**When to use:** When mutation success should refresh related queries
**Example:**
```typescript
// Source: useAnnouncementsAdmin.ts + D-30
export function useAssignRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }: { userId: number; roleId: number }) =>
      apiClient.post(`/users/${userId}/role`, { roleId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['pending-users'] });
      // NOT invalidating ['roles'] per D-30
    },
  });
}
```

### Pattern 3: Modal/Drawer Component with Internal State
**What:** Component manages form state internally via Ant Design Form.useForm()
**When to use:** Complex modal/drawer with form inputs
**Example:**
```typescript
// Source: AnnouncementModal.tsx pattern
export function RoleAssignmentModal({ user, roles, open, onClose, onSuccess }: Props) {
  const [form] = Form.useForm();
  const assignRole = useAssignRole();

  useEffect(() => {
    if (open) {
      form.setFieldsValue({ roleId: user.roleId }); // Pre-select current role
    }
  }, [open, user.roleId, form]);

  const handleSubmit = async () => {
    const values = await form.validateFields();
    await assignRole.mutateAsync({ userId: user.id, roleId: values.roleId });
    onSuccess();
  };

  return (
    <Modal open={open} onCancel={onClose} onOk={handleSubmit}>
      <Form form={form}>
        <Form.Item name="roleId" label="角色">
          <Select>
            {roles.map(role => (
              <Select.Option key={role.id} value={role.id}>{role.name}</Select.Option>
            ))}
          </Select>
        </Form.Item>
      </Form>
    </Modal>
  );
}
```

### Anti-Patterns to Avoid
- **Hardcoding colors in components:** Use Tailwind className mapping per D-27
- **Invalidating all queries on mutation:** Per D-30, only invalidate `['users']` and `['pending-users']`
- **Using inline style objects:** Use Tailwind classes, not `style={{ color: '#xxx' }}`

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| API client | Custom fetch wrapper | `apiClient` from `../api/client` | Already configured with JWT interceptor, error handling |
| Query key naming | Random strings | `['users']`, `['roles']` etc. | Consistent cache management, easy invalidation |
| Response unwrapping | `response.data.data` manually | `.then(r => r.data.data)` | Consistent with existing hooks pattern |
| Form validation | Custom validation | Ant Design Form validation | Built-in, consistent with AnnouncementModal |

## Common Pitfalls

### Pitfall 1: RoleAssignmentModal Missing Current Role Pre-selection
**What goes wrong:** Select dropdown shows no default selection even when user has a role
**Why it happens:** Forgetting to set `defaultValue` or `form.setFieldsValue` with `user.roleId`
**How to avoid:** Per D-28, use `<Select defaultValue={user.roleId}>` or `form.setFieldsValue({ roleId: user.roleId })` in useEffect

### Pitfall 2: Missing Query Invalidation After Role Assignment
**What goes wrong:** User list doesn't update after role change, stale data displayed
**Why it happens:** Forgetting to call `queryClient.invalidateQueries` in mutation onSuccess
**How to avoid:** Per D-30, invalidate `['users']` AND `['pending-users']` on success

### Pitfall 3: StatusBadge Color Mismatch with Design System
**What goes wrong:** Badge colors inconsistent with other parts of the app
**Why it happens:** Hardcoding colors differently from spec (pending=yellow, approved=green, rejected=red)
**How to avoid:** Per D-27, use exact Tailwind mapping: `pending=text-yellow-600 bg-yellow-50`, `approved=text-green-600 bg-green-50`, `rejected=text-red-600 bg-red-50`

### Pitfall 4: ApprovalHistoryDrawer Not Handling Empty State
**What goes wrong:** Empty array shows blank drawer instead of "暂无审批记录"
**Why it happens:** Not checking for empty `records` array and showing `<Empty>` component
**How to avoid:** Per D-29, add conditional rendering: `records.length === 0 ? <Empty description="暂无审批记录" /> : <Timeline>...`

## Code Examples

### useRoles Hook (D-21, D-24)
```typescript
// Source: existing useAnnouncements pattern + D-21, D-24
import { useQuery } from '@tanstack/react-query';
import apiClient from '../api/client';

interface Role {
  id: number;
  name: string;
  description: string;
}

export function useRoles() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['roles'],
    queryFn: () => apiClient.get('/roles', { params: { isActive: true } }).then(r => r.data.data),
    staleTime: Infinity, // D-24: roles rarely change
  });

  return { roles: data || [], isLoading, error };
}
```

### useUsers Hook (D-20, D-25)
```typescript
// Source: usePendingUsers.ts + D-20, D-25
interface UseUsersOptions {
  status?: 'pending' | 'approved' | 'rejected';
  page?: number;
  pageSize?: number;
}

export function useUsers({ status, page = 1, pageSize = 20 }: UseUsersOptions = {}) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['users', { status, page, pageSize }],
    queryFn: () => apiClient.get('/users', { params: { status, page, pageSize } }).then(r => r.data.data),
    staleTime: 1 * 60 * 1000, // D-25: 1 minute
  });

  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}
```

### useApprovalHistory Hook (D-22, D-26)
```typescript
// Source: D-22, D-26
interface ApprovalRecord {
  id: number;
  userId: number;
  action: 'approve' | 'reject';
  reason?: string;
  createdAt: string;
  admin: { id: number; username: string };
}

export function useApprovalHistory(userId: number) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['approval-history', userId],
    queryFn: () => apiClient.get(`/users/${userId}/approval-records`).then(r => r.data.data),
    staleTime: 30 * 1000, // D-26: 30 seconds
    enabled: !!userId, // Only run when userId is provided
  });

  return { records: data || [], isLoading, error };
}
```

### StatusBadge Component (D-27)
```typescript
// Source: D-27
import { Tag } from 'antd';

interface StatusBadgeProps {
  status: 'pending' | 'approved' | 'rejected';
}

const statusConfig = {
  pending: { className: 'text-yellow-600 bg-yellow-50', text: '待审批' },
  approved: { className: 'text-green-600 bg-green-50', text: '已通过' },
  rejected: { className: 'text-red-600 bg-red-50', text: '已拒绝' },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <Tag className={config.className}>
      {config.text}
    </Tag>
  );
}
```

### ApprovalHistoryDrawer with Empty State (D-29)
```typescript
// Source: D-29 + Ant Design Drawer + Timeline pattern
import { Drawer, Timeline, Empty } from 'antd';
import { useApprovalHistory } from '../hooks/useApprovalHistory';

interface ApprovalHistoryDrawerProps {
  userId: number;
  open: boolean;
  onClose: () => void;
}

export function ApprovalHistoryDrawer({ userId, open, onClose }: ApprovalHistoryDrawerProps) {
  const { records, isLoading } = useApprovalHistory(userId);

  return (
    <Drawer title="审批历史" open={open} onClose={onClose} width={400}>
      {records.length === 0 ? (
        <Empty description="暂无审批记录" />
      ) : (
        <Timeline
          items={records.map(record => ({
            color: record.action === 'approve' ? 'green' : 'red',
            children: (
              <>
                <div>{record.admin.username} {record.action === 'approve' ? '通过了' : '拒绝了'}申请</div>
                {record.reason && <div className="text-gray-500">原因：{record.reason}</div>}
                <div className="text-gray-400 text-sm">{new Date(record.createdAt).toLocaleString('zh-CN')}</div>
              </>
            ),
          }))}
        />
      )}
    </Drawer>
  );
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Inline status rendering in Table | StatusBadge component | Phase 16 | Reusable across all user tables |
| Role list fetched per page | useRoles with staleTime: Infinity | Phase 16 | Reduced API calls for static data |
| Manual mutation + refetch | useAssignRole with precise invalidation | Phase 16 | Better UX, less unnecessary requests |

## Open Questions

1. **Role assignment API method (POST vs PUT)**
   - What we know: D-23 mentions `POST /users/:id/role` or `PUT /users/:id/role`
   - What's unclear: Which HTTP method Phase 15 backend implemented
   - Recommendation: Check Phase 15 implementation; if uncertain, use POST as more RESTful for resource creation action

2. **User type extension for status field**
   - What we know: Existing User type in types/index.ts lacks `status` field
   - What's unclear: Whether to extend existing User interface or create UserManagement variant
   - Recommendation: Extend existing User interface since this is a superset, not a different entity

## Environment Availability

Step 2.6: SKIPPED (no external dependencies - pure frontend implementation using existing TanStack Query, Ant Design, and TailwindCSS)

## Sources

### Primary (HIGH confidence)
- `frontend/src/hooks/useAnnouncementsAdmin.ts` - TanStack Query hook pattern (useQuery + useMutation + useQueryClient)
- `frontend/src/hooks/usePendingUsers.ts` - User query hook pattern with pagination
- `frontend/src/pages/Announcements/AnnouncementModal.tsx` - Modal + Form pattern with useEffect reset
- `frontend/src/pages/Operations/PendingUsersPage.tsx` - Table + operation column pattern
- `frontend/src/types/index.ts` - User/Role type definitions
- `frontend/src/api/client.ts` - API client with JWT interceptor
- `.planning/phases/15-backend-api-extension/15-CONTEXT.md` - API endpoints (D-17, D-18)
- `.planning/phases/16-frontend-hooks-components/16-CONTEXT.md` - All decisions locked (D-20 ~ D-30)

### Secondary (MEDIUM confidence)
- TanStack Query v5 documentation - hook patterns

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - all libraries are project-standard, no new dependencies
- Architecture: HIGH - follows existing patterns exactly (useAnnouncementsAdmin.ts, AnnouncementModal.tsx)
- Pitfalls: HIGH - identified from existing patterns and locked decisions

**Research date:** 2026-04-29
**Valid until:** 2026-05-29 (30 days - stable domain, no fast-moving APIs)
