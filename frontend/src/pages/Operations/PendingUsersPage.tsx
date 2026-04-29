import { useState } from 'react';
import { Table, Button, Modal, Input, message } from 'antd';
import { CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { usePendingUsers, useApproveUser, useRejectUser } from '../../hooks/usePendingUsers';

const { TextArea } = Input;

export default function PendingUsersPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rejectModal, setRejectModal] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { users, total, isLoading, refetch } = usePendingUsers(page, pageSize);
  const approveMutation = useApproveUser();
  const rejectMutation = useRejectUser();

  const handleApprove = async (id: number) => {
    try {
      await approveMutation.mutateAsync(id);
      message.success('用户已审批通过');
    } catch { message.error('操作失败'); }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    if (!rejectReason.trim()) { message.error('请填写拒绝原因'); return; }
    try {
      await rejectMutation.mutateAsync({ id: rejectModal, reason: rejectReason });
      message.success('已拒绝该用户');
      setRejectModal(null);
      setRejectReason('');
    } catch { message.error('操作失败'); }
  };

  const columns = [
    { title: 'Email', dataIndex: 'email', key: 'email' },
    { title: '用户名', dataIndex: 'username', key: 'username' },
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
          <Button type="link" icon={<CheckOutlined />} onClick={() => handleApprove(record.id)}>
            通过
          </Button>
          <Button type="link" danger icon={<CloseOutlined />} onClick={() => setRejectModal(record.id)}>
            拒绝
          </Button>
        </>
      ),
    },
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">用户审批</h1>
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
      {users.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">暂无待审批用户</div>
      )}
      <Modal
        title="确认拒绝用户"
        open={!!rejectModal}
        onOk={handleReject}
        onCancel={() => { setRejectModal(null); setRejectReason(''); }}
        okText="确认拒绝"
        cancelText="取消"
      >
        <p className="mb-2">请填写拒绝原因：</p>
        <TextArea rows={3} value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="拒绝原因" />
      </Modal>
    </div>
  );
}
