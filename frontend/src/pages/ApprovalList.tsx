import { useState } from 'react';
import { Table, Tag, Button, Space, Divider } from '../components/ui/shadcn-compat';
import type { TableColumnsType } from '../components/ui/shadcn-compat';
import { CheckCircleOutlined, CloseCircleOutlined } from '../components/ui/icons';
import { useApprovals, useApproveExecution, useRejectExecution } from '../hooks/useApprovals';
import type { Approval, ApprovalStatus } from '../types/approval';
import { notify as message } from '../lib/notify';
import { Select, Drawer, Form, Input, Descriptions } from '../components/ui/shadcn-compat';

const statusColors: Record<ApprovalStatus, string> = {
  pending: 'processing',
  approved: 'success',
  rejected: 'error',
};

const statusLabels: Record<ApprovalStatus, string> = {
  pending: '待审批',
  approved: '已批准',
  rejected: '已拒绝',
};

export default function ApprovalListPage() {
  const [filterStatus, setFilterStatus] = useState<ApprovalStatus | undefined>(undefined);
  const { data, isLoading } = useApprovals(filterStatus);
  const approveMutation = useApproveExecution();
  const rejectMutation = useRejectExecution();

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState<Approval | null>(null);
  const [approveForm] = Form.useForm();
  const [rejectForm] = Form.useForm();
  const [rejectModalVisible, setRejectModalVisible] = useState(false);
  const [messageApi, contextHolder] = message.useMessage();

  const approvals = data?.list || [];

  const handleRowClick = (record: Approval) => {
    setSelectedApproval(record);
    setDrawerOpen(true);
  };

  const handleApprove = async (record: Approval) => {
    try {
      const reason = approveForm.getFieldValue('approveReason') || '';
      await approveMutation.mutateAsync({ id: record.id, reason });
      messageApi.success('已批准');
      setDrawerOpen(false);
    } catch (err) {
      messageApi.error(err instanceof Error ? err.message : '批准失败');
    }
  };

  const handleReject = async (record: Approval) => {
    try {
      const reason = rejectForm.getFieldValue('rejectReason');
      if (!reason) {
        messageApi.warning('请输入拒绝理由');
        return;
      }
      await rejectMutation.mutateAsync({ id: record.id, reason });
      messageApi.success('已拒绝');
      setRejectModalVisible(false);
      setDrawerOpen(false);
    } catch (err) {
      messageApi.error(err instanceof Error ? err.message : '拒绝失败');
    }
  };

  const columns: TableColumnsType<Approval> = [
    {
      title: '工作流',
      dataIndex: 'workflowName',
      key: 'workflowName',
      width: 200,
    },
    {
      title: '申请人',
      dataIndex: 'requesterName',
      key: 'requesterName',
      width: 120,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: ApprovalStatus) => (
        <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>
      ),
    },
    {
      title: '审批人',
      dataIndex: 'approverName',
      key: 'approverName',
      width: 120,
      render: (name: string) => name || '-',
    },
    {
      title: '申请时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (createdAt: string) => new Date(createdAt).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      render: (_: unknown, record: Approval) => {
        if (record.status !== 'pending') return null;
        return (
          <Space>
            <Button
              type="link"
              icon={<CheckCircleOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                handleRowClick(record);
                // Auto-open approve reason input after drawer opens
                setTimeout(() => approveForm.setFieldValue('approveReason', ''), 100);
              }}
            >
              批准
            </Button>
            <Button
              type="link"
              danger
              icon={<CloseCircleOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedApproval(record);
                setRejectModalVisible(true);
                rejectForm.setFieldValue('rejectReason', '');
              }}
            >
              拒绝
            </Button>
          </Space>
        );
      },
    },
  ];

  return (
    <div className="page-shell">
      {contextHolder}
      <div className="page-header">
        <h2 className="page-title">审批管理</h2>
        <Space>
          <span className="text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272]">状态筛选：</span>
          <Select
            value={filterStatus}
            onChange={setFilterStatus}
            style={{ width: 140 }}
            allowClear
            placeholder="全部状态"
            options={[
              { value: 'pending', label: '待审批' },
              { value: 'approved', label: '已批准' },
              { value: 'rejected', label: '已拒绝' },
            ]}
          />
        </Space>
      </div>

      <Table
        columns={columns}
        dataSource={approvals}
        loading={isLoading}
        rowKey="id"
        pagination={{ pageSize: 10, showTotal: (total) => `共 ${total} 条` }}
        onRow={(record) => ({
          onClick: () => handleRowClick(record),
          style: { cursor: 'pointer' },
        })}
      />

      {/* Approval Detail Drawer */}
      <Drawer
        title="审批详情"
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          setSelectedApproval(null);
        }}
        width={520}
        footer={
          selectedApproval?.status === 'pending' ? (
            <Space style={{ float: 'right' }}>
              <Button onClick={() => setDrawerOpen(false)}>取消</Button>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                loading={approveMutation.isPending}
                onClick={() => selectedApproval && handleApprove(selectedApproval)}
              >
                批准
              </Button>
            </Space>
          ) : null
        }
      >
        {selectedApproval && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="工作流">{selectedApproval.workflowName}</Descriptions.Item>
              <Descriptions.Item label="申请人">{selectedApproval.requesterName}</Descriptions.Item>
              <Descriptions.Item label="状态">
                <Tag color={statusColors[selectedApproval.status]}>
                  {statusLabels[selectedApproval.status]}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="审批人">{selectedApproval.approverName || '-'}</Descriptions.Item>
              <Descriptions.Item label="申请时间">
                {new Date(selectedApproval.createdAt).toLocaleString('zh-CN')}
              </Descriptions.Item>
              {selectedApproval.approvedAt && (
                <Descriptions.Item label="审批时间">
                  {new Date(selectedApproval.updatedAt).toLocaleString('zh-CN')}
                </Descriptions.Item>
              )}
              {selectedApproval.approvalReason && (
                <Descriptions.Item label="审批理由">{selectedApproval.approvalReason}</Descriptions.Item>
              )}
            </Descriptions>

            {selectedApproval.status === 'pending' && (
              <>
                <Divider />
                <Form form={approveForm} layout="vertical">
                  <Form.Item name="approveReason" label="批准备注（可选）">
                    <Input.TextArea rows={2} placeholder="输入批准备注（可选）" />
                  </Form.Item>
                </Form>
              </>
            )}
          </>
        )}
      </Drawer>

      {/* Reject Reason Modal */}
      {selectedApproval && (
        <Form form={rejectForm} layout="vertical">
          <Drawer
            title="拒绝审批"
            open={rejectModalVisible}
            onClose={() => setRejectModalVisible(false)}
            width={400}
            footer={
              <Space style={{ float: 'right' }}>
                <Button onClick={() => setRejectModalVisible(false)}>取消</Button>
                <Button
                  danger
                  type="primary"
                  icon={<CloseCircleOutlined />}
                  loading={rejectMutation.isPending}
                  onClick={() => handleReject(selectedApproval)}
                >
                  确认拒绝
                </Button>
              </Space>
            }
          >
            <Form.Item
              name="rejectReason"
              label="拒绝理由"
              rules={[{ required: true, message: '请输入拒绝理由' }]}
            >
              <Input.TextArea rows={3} placeholder="请输入拒绝理由" />
            </Form.Item>
          </Drawer>
        </Form>
      )}
    </div>
  );
}
