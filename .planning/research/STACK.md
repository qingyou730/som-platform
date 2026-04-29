# Stack Research: User Management UI Improvements (v1.4)

**Domain:** User list page with role assignment, status badges, approval history display
**Project:** SOM-Platform v1.4
**Researched:** 2026-04-29
**Confidence:** HIGH (verified via existing project patterns and Ant Design v5 documentation)

---

## Executive Summary

v1.4 adds UI improvements to the existing user management system. The backend already has most capabilities (`GET /users` with status filter, role assignment endpoint, UserApprovalRecord model). The primary additions are:

1. **New backend endpoints**: List all roles, get user approval history
2. **Frontend page transformation**: Convert `PendingUsersPage` to full `UserManagementPage`
3. **New UI patterns**: Status badges, role assignment modal, expandable approval history

No new libraries required. Ant Design v5 covers all UI requirements.

---

## Required Changes

### Backend Changes

#### 1. New: List Roles Endpoint

**Why needed**: Role assignment modal requires dropdown of available roles.

```go
// routes/role.go — New file
func RegisterRoleRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware) {
    roles := rg.Group("/roles")
    roles.Use(jwtMW.MiddlewareFunc())
    {
        roles.GET("", ctrl.List) // Public to authenticated users (for role assignment dropdown)
    }
}

// controllers/role_controller.go
func (ctrl *RoleController) List(c *gin.Context) {
    roles, err := ctrl.svc.ListAll()
    if err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    response.Success(c, roles)
}
```

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/roles` | List all roles | Authenticated |

#### 2. New: User Approval History Endpoint

**Why needed**: Display approval time, approver info, and rejection reason for each user.

```go
// routes/user.go — Add to existing
users.GET("/:id/approval-history", ctrl.GetApprovalHistory)
```

```go
// controllers/user_controller.go
func (ctrl *UserController) GetApprovalHistory(c *gin.Context) {
    id, _ := strconv.ParseUint(c.Param("id"), 10, 64)
    records, err := ctrl.svc.GetApprovalHistory(uint(id))
    if err != nil {
        response.Error(c, 500, err.Error())
        return
    }
    response.Success(c, records)
}
```

| Method | Endpoint | Purpose | Auth |
|--------|----------|---------|------|
| `GET` | `/api/v1/users/:id/approval-history` | Get user's approval records | Admin |

#### 3. Extend: User List Response

**Why needed**: Include `UserApprovalRecord` in user list response for inline display.

The existing `GET /users` with `?status=` filter already exists. Consider adding `include=approval_history` query param or modify service to preload `UserApprovalRecord`.

---

### Frontend Changes

#### 1. New Hooks Required

```typescript
// hooks/useUsers.ts — Extend existing
export function useUsers(page = 1, pageSize = 20, status?: string) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['users', page, pageSize, status],
    queryFn: () => apiClient.get('/users', { 
      params: { page, pageSize, status } 
    }).then(r => r.data.data),
  });
  return { users: data?.list || [], total: data?.total || 0, isLoading, refetch };
}

export function useAssignRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }: { userId: number; roleId: number }) =>
      apiClient.post('/users/assign-role', { userId, roleId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}
```

```typescript
// hooks/useRoles.ts — New file
export function useRoles() {
  return useQuery({
    queryKey: ['roles'],
    queryFn: () => apiClient.get('/roles').then(r => r.data.data),
  });
}
```

```typescript
// hooks/useUserApprovalHistory.ts — New file
export function useUserApprovalHistory(userId: number) {
  return useQuery({
    queryKey: ['users', userId, 'approval-history'],
    queryFn: () => apiClient.get(`/users/${userId}/approval-history`).then(r => r.data.data),
    enabled: !!userId,
  });
}
```

#### 2. Status Badge Component

**Pattern**: Ant Design Tag with color coding based on status.

```typescript
// components/UserStatusBadge.tsx
import { Tag } from 'antd';

const statusConfig = {
  approved: { color: 'green', text: '已通过' },
  rejected: { color: 'red', text: '已拒绝' },
  pending: { color: 'gold', text: '待审批' },
};

export function UserStatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || { color: 'default', text: status };
  return <Tag color={config.color}>{config.text}</Tag>;
}
```

| Status | Color | Ant Design Token |
|--------|-------|------------------|
| approved | green | `success` |
| rejected | red | `error` |
| pending | gold | `warning` |

#### 3. Role Assignment Modal

**Pattern**: Ant Design Modal + Form + Select.

```typescript
// components/RoleAssignmentModal.tsx
import { Modal, Form, Select, message } from 'antd';

interface Props {
  open: boolean;
  user: User | null;
  roles: Role[];
  onClose: () => void;
  onAssign: (userId: number, roleId: number) => Promise<void>;
}

export function RoleAssignmentModal({ open, user, roles, onClose, onAssign }: Props) {
  const [form] = Form.useForm();
  const assignMutation = useAssignRole();

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      await assignMutation.mutateAsync({ userId: user!.id, roleId: values.roleId });
      message.success('角色分配成功');
      onClose();
    } catch {
      message.error('角色分配失败');
    }
  };

  return (
    <Modal
      title={`授权角色 - ${user?.username}`}
      open={open}
      onOk={handleOk}
      onCancel={onClose}
      okText="确认分配"
      cancelText="取消"
    >
      <Form form={form} layout="vertical" initialValues={{ roleId: user?.roleId }}>
        <Form.Item
          name="roleId"
          label="选择角色"
          rules={[{ required: true, message: '请选择角色' }]}
        >
          <Select placeholder="请选择角色">
            {roles.map(role => (
              <Select.Option key={role.id} value={role.id}>
                {role.name} — {role.description}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>
      </Form>
    </Modal>
  );
}
```

#### 4. User Management Page (Transform from PendingUsersPage)

**Key changes**:
- Table columns: Email, Username, Role, Status (badge), CreatedAt, Actions
- Status filter dropdown (All/Pending/Approved/Rejected)
- Expandable row or drawer for approval history
- "授权角色" button in actions column

```typescript
// pages/Operations/UserManagementPage.tsx
import { useState } from 'react';
import { Table, Button, Tag, Drawer } from 'antd';
import { useUsers, useRoles } from '../../hooks';
import { UserStatusBadge } from '../../components/UserStatusBadge';
import { RoleAssignmentModal } from '../../components/RoleAssignmentModal';
import { ApprovalHistoryPanel } from '../../components/ApprovalHistoryPanel';

export default function UserManagementPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [roleModal, setRoleModal] = useState<{ open: boolean; user: User | null }>({ open: false, user: null });
  const [historyDrawer, setHistoryDrawer] = useState<{ open: boolean; userId: number | null }>({ open: false, userId: null });

  const { users, total, isLoading, refetch } = useUsers(page, pageSize, statusFilter);
  const { roles } = useRoles();

  const columns = [
    { title: 'Email', dataIndex: 'email', key: 'email' },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    { 
      title: '角色', 
      dataIndex: ['role', 'name'], 
      key: 'role',
      render: (name: string) => name || <span className="text-gray-400">未分配</span>,
    },
    { 
      title: '状态', 
      dataIndex: 'status', 
      key: 'status',
      render: (status: string) => <UserStatusBadge status={status} />,
      filters: [
        { text: '待审批', value: 'pending' },
        { text: '已通过', value: 'approved' },
        { text: '已拒绝', value: 'rejected' },
      ],
      onFilter: (value, record) => record.status === value,
    },
    { 
      title: '注册时间', 
      dataIndex: 'createdAt', 
      key: 'createdAt',
      render: (t: string) => new Date(t).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: any) => (
        <>
          <Button type="link" onClick={() => setHistoryDrawer({ open: true, userId: record.id })}>
            查看历史
          </Button>
          <Button type="link" onClick={() => setRoleModal({ open: true, user: record })}>
            授权角色
          </Button>
        </>
      ),
    },
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">用户管理</h1>
      <Table
        columns={columns}
        dataSource={users}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page, pageSize, total,
          onChange: (p, ps) => { setPage(p); setPageSize(ps); },
        }}
      />
      <RoleAssignmentModal
        open={roleModal.open}
        user={roleModal.user}
        roles={roles}
        onClose={() => setRoleModal({ open: false, user: null })}
        onAssign={async (userId, roleId) => {
          await assignRole({ userId, roleId });
          refetch();
        }}
      />
      <Drawer
        title="审批历史"
        open={historyDrawer.open}
        onClose={() => setHistoryDrawer({ open: false, userId: null })}
        width={500}
      >
        <ApprovalHistoryPanel userId={historyDrawer.userId} />
      </Drawer>
    </div>
  );
}
```

#### 5. Approval History Panel Component

```typescript
// components/ApprovalHistoryPanel.tsx
import { Timeline, Descriptions } from 'antd';
import { useUserApprovalHistory } from '../../hooks/useUserApprovalHistory';
import { UserStatusBadge } from './UserStatusBadge';

export function ApprovalHistoryPanel({ userId }: { userId: number | null }) {
  const { records, isLoading } = useUserApprovalHistory(userId!);

  if (isLoading) return <div>加载中...</div>;
  if (!records?.length) return <div>暂无审批记录</div>;

  return (
    <Timeline
      items={records.map(record => ({
        color: record.action === 'approve' ? 'green' : 'red',
        children: (
          <div>
            <Descriptions size="small" column={1}>
              <Descriptions.Item label="操作">
                {record.action === 'approve' ? '通过' : '拒绝'}
              </Descriptions.Item>
              <Descriptions.Item label="审批人">ID: {record.adminId}</Descriptions.Item>
              <Descriptions.Item label="时间">
                {new Date(record.createdAt).toLocaleString('zh-CN')}
              </Descriptions.Item>
              {record.reason && (
                <Descriptions.Item label="原因">{record.reason}</Descriptions.Item>
              )}
            </Descriptions>
          </div>
        ),
      }))}
    />
  );
}
```

---

## Technology Assessment

### Core Assessment: Minimal Additions Required

| Requirement | Solution | Changes Needed |
|------------|----------|----------------|
| Status badges | Ant Design Tag | Already in stack |
| Role assignment modal | Ant Design Modal + Form + Select | Already in stack |
| Approval history | Ant Design Timeline + Drawer | Already in stack |
| User list with filters | Ant Design Table | Already in stack |
| List roles endpoint | New backend endpoint | 1 new route + controller |
| Approval history endpoint | New backend endpoint | 1 new route + controller |
| New hooks | TanStack Query useQuery/useMutation | Already in stack |

### What Already Exists (DO NOT Re-implement)

| Capability | Location | Use For |
|------------|----------|---------|
| `GET /users?status=` | routes/user.go | User list with status filter |
| `POST /users/assign-role` | routes/user.go | Role assignment |
| `UserApprovalRecord` model | models/user_approval.go | Approval history storage |
| `User.Status` enum | models/user.go | pending/approved/rejected |
| Ant Design Table | package.json | User list display |
| TanStack Query | package.json | Data fetching/caching |

---

## Version Compatibility

| Package | Current | Compatible | Notes |
|---------|---------|------------|-------|
| React | 19.x | Yes | Already in project |
| Ant Design | v5.x | Yes | Table/Modal/Form/Timeline all stable |
| TanStack Query | v5.x | Yes | useQuery/useMutation patterns unchanged |
| Gin | v1.10.x | Yes | Route pattern unchanged |
| GORM | v2 | Yes | Association preload available |

---

## Alternatives Considered

### Status Badge: Tag vs Badge vs Color
**Decision**: Ant Design Tag is correct.

- Tag provides text + color, appropriate for status labels
- Badge is for counts/notifications
- Color text only has accessibility concerns

### Approval History: Drawer vs Modal vs Expanded Row
**Decision**: Drawer is correct.

- Modal interrupts flow too much for viewing history
- Expanded row works for single record, but history may have multiple entries
- Drawer provides good balance: accessible but non-blocking

### Role Modal: Select in Table vs Separate Modal
**Decision**: Separate Modal is correct.

- Inline editing in tables is error-prone
- Role assignment is a significant action requiring confirmation
- Modal allows showing role descriptions before selection

---

## Anti-Patterns to Avoid

| Anti-Pattern | Why Avoid | Instead |
|--------------|-----------|---------|
| Separate page for role assignment | Too many clicks for common operation | Modal in page |
| Status as text only | Poor visual scanning | Colored badges |
| Deleting rejected users | Loses audit trail | Keep record, status-based filtering |
| Fetching all users at once | Memory/performance issue | Pagination (page/pageSize) |
| Separate endpoints for each status | Endpoint proliferation | Query param filter |

---

## Sources

- **Ant Design v5 Table**: https://ant.design/components/table — Filters, pagination, expandable rows
- **Ant Design v5 Modal**: https://ant.design/components/modal — Form integration, async confirmation
- **Ant Design v5 Tag**: https://ant.design/components/tag — Status badges with color
- **Ant Design v5 Drawer**: https://ant.design/components/drawer — Approval history panel
- **Ant Design v5 Timeline**: https://ant.design/components/timeline — Sequential approval records
- **TanStack Query v5**: https://tanstack.com/query/latest — Existing in project stack
- **Existing Patterns**: `PendingUsersPage.tsx`, `usePendingUsers.ts` — Project-specific

---

*Stack research for: User Management UI Improvements v1.4*
*Researched: 2026-04-29*
