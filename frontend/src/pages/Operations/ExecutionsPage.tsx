import { useState } from 'react';
import { Table, Button, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, EyeOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ExecutionSubmitModal } from '../../components/operations/ExecutionSubmitModal';
import { useExecutions } from '../../hooks/useExecutions';
import type { Execution } from '../../api/operations';

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  pending: { color: 'default', label: '等待中' },
  running: { color: 'processing', label: '执行中' },
  success: { color: 'success', label: '成功' },
  failed: { color: 'error', label: '失败' },
  partial: { color: 'warning', label: '部分成功' },
  cancelled: { color: 'default', label: '已取消' },
};

export default function ExecutionsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const navigate = useNavigate();

  const { executions, total, isLoading } = useExecutions(page, pageSize);

  const handleViewDetail = (executionId: string) => {
    navigate(`/operations/executions/${executionId}`);
  };

  const handleSubmitSuccess = (executionId: string) => {
    navigate(`/operations/executions/${executionId}`);
  };

  const columns: TableColumnsType<Execution> = [
    {
      title: '执行时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString('zh-CN'),
    },
    {
      title: '脚本名',
      dataIndex: 'scriptName',
      key: 'scriptName',
      render: (name: string, record: Execution) => name || `脚本 #${record.scriptId}`,
    },
    {
      title: '目标主机',
      dataIndex: 'hostNames',
      key: 'hostNames',
      render: (hostNames: string[] | undefined) => {
        const names = hostNames || [];
        const count = names.length;
        if (count === 0) {
          return '-';
        }
        const firstName = names[0];
        if (count === 1) {
          return firstName;
        }
        return `${firstName} (+${count - 1} 台)`;
      },
    },
    {
      title: '执行模式',
      dataIndex: 'mode',
      key: 'mode',
      render: (mode: string) => (
        <Tag color={mode === 'parallel' ? 'purple' : 'cyan'}>
          {mode === 'parallel' ? '并行' : '串行'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const config = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
        return <Tag color={config.color}>{config.label}</Tag>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Execution) => (
        <Button
          type="text"
          icon={<EyeOutlined />}
          onClick={() => handleViewDetail(record.executionId)}
        >
          查看详情
        </Button>
      ),
    },
  ];

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">执行历史</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          提交执行
        </Button>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={executions}
        rowKey="executionId"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total) => `共 ${total} 条`,
          onChange: (p, ps) => {
            setPage(p);
            setPageSize(ps);
          },
        }}
      />

      {/* Empty state */}
      {executions.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p>暂无执行记录</p>
          <p className="text-sm">从脚本管理页面提交您的第一次执行</p>
        </div>
      )}

      {/* Submit Modal */}
      <ExecutionSubmitModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSubmitSuccess}
      />
    </div>
  );
}
