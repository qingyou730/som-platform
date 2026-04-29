import { useState } from 'react';
import { Tabs, Table, Button } from 'antd';
import { UserStatusBadge } from '../../components/UserStatusBadge';
import { RoleAssignmentModal } from '../../components/RoleAssignmentModal';
import { ApprovalHistoryDrawer } from '../../components/ApprovalHistoryDrawer';
import { useUsers } from '../../hooks/useUsers';
import { useRoles } from '../../hooks/useRoles';
import type { User } from '../../types';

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
    { title: 'Email', dataIndex: 'email', key: 'email' },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => <UserStatusBadge status={status as 'pending' | 'approved' | 'rejected'} />
    },
    {
      title: '角色',
      key: 'role',
      render: (_: any, record: User) => record.role?.name || '-'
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
      render: (_: any, record: User) => (
        <>
          <Button type="link" onClick={() => setSelectedUser(record)}>授权角色</Button>
          <Button type="link" onClick={() => setHistoryUserId(record.id)}>审批历史</Button>
        </>
      ),
    },
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">用户管理</h1>
      <Tabs
        activeKey={activeTab}
        onChange={(k) => { setActiveTab(k as any); setPage(1); }}
      >
        <Tab key="all" tab="全部" />
        <Tab key="pending" tab="待审批" />
        <Tab key="approved" tab="已通过" />
        <Tab key="rejected" tab="已拒绝" />
      </Tabs>
      <Table
        columns={columns}
        dataSource={users}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize,
          total,
          onChange: (p, ps) => { setPage(p); setPageSize(ps); },
        }}
      />
      <RoleAssignmentModal
        user={selectedUser}
        roles={roles}
        open={!!selectedUser}
        onClose={() => setSelectedUser(null)}
        onSuccess={() => setSelectedUser(null)}
      />
      <ApprovalHistoryDrawer
        userId={historyUserId}
        open={!!historyUserId}
        onClose={() => setHistoryUserId(null)}
      />
    </div>
  );
}
