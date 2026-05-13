import { useState } from 'react';
import { Table, Button, Tag, Space, Modal, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, AimOutlined, CheckCircleOutlined, CloseCircleOutlined } from '@ant-design/icons';
import { HostModal } from '../../components/operations/HostModal';
import { useHosts, useDeleteHost, useTestHostConnection } from '../../hooks/useHosts';
import { useCredentials } from '../../hooks/useCredentials';
import type { Host } from '../../api/operations';

export default function HostsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingHost, setEditingHost] = useState<Host | undefined>();
  const [testingHostId, setTestingHostId] = useState<number | null>(null);
  const [testResult, setTestResult] = useState<{id: number; success: boolean; error?: string} | null>(null);

  const { hosts, total, isLoading, refetch } = useHosts(page, pageSize);
  const { credentials } = useCredentials(1, 100);
  const deleteMutation = useDeleteHost();
  const testMutation = useTestHostConnection();

  const getCredentialName = (credId?: number) => {
    if (!credId) return '-';
    const cred = credentials.find(c => c.id === credId);
    return cred ? cred.name : '-';
  };

  const handleEdit = (record: Host) => {
    setEditingHost(record);
    setModalOpen(true);
  };

  const handleDelete = (record: Host) => {
    Modal.confirm({
      title: '确认删除',
      content: `确认删除主机 "${record.name}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deleteMutation.mutateAsync(record.id);
          message.success('主机已删除');
          refetch();
        } catch {
          message.error('删除失败，请重试');
        }
      },
    });
  };

  const handleTestConnection = async (record: Host) => {
    setTestingHostId(record.id);
    setTestResult(null);
    try {
      const result = await testMutation.mutateAsync(record.id);
      setTestResult({ id: record.id, success: result.success, error: result.error });
      if (result.success) {
        message.success('连接成功');
      } else {
        message.error(`连接失败: ${result.error}`);
      }
    } catch {
      message.error('连接测试失败');
    } finally {
      setTestingHostId(null);
    }
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingHost(undefined);
  };

  const columns: TableColumnsType<Host> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'IP/主机名',
      dataIndex: 'hostname',
      key: 'hostname',
    },
    {
      title: '端口',
      dataIndex: 'port',
      key: 'port',
      render: (port: number) => port || 22,
    },
    {
      title: '标签',
      dataIndex: 'tags',
      key: 'tags',
      render: (tags: string[]) => (
        <>
          {tags?.map((tag) => (
            <Tag key={tag} color="blue" style={{ marginRight: 4 }}>
              {tag}
            </Tag>
          ))}
        </>
      ),
    },
    {
      title: '默认凭证',
      dataIndex: 'defaultCredId',
      key: 'defaultCredId',
      render: (credId?: number) => getCredentialName(credId),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Host) => (
        <Space>
          <Button
            type="text"
            icon={testResult && testResult.id === record.id ? (
              testResult.success ? <CheckCircleOutlined style={{ color: 'green' }} /> : <CloseCircleOutlined style={{ color: 'red' }} />
            ) : (
              <AimOutlined />
            )}
            onClick={() => handleTestConnection(record)}
            loading={testingHostId === record.id}
          >
            测试连接
          </Button>
          <Button
            type="text"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(record)}
          >
            删除
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">主机管理</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          添加主机
        </Button>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={hosts}
        rowKey="id"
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
      {hosts.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8 py-12">
          <AimOutlined style={{ fontSize: 48, color: '#bfbfbf' }} className="mb-4" />
          <p className="text-lg font-medium mb-2">暂无主机</p>
          <p className="text-sm">点击上方按钮添加您的第一台 SSH 主机</p>
        </div>
      )}

      {/* Modal */}
      <HostModal
        open={modalOpen}
        onClose={handleModalClose}
        editingHost={editingHost}
      />
    </div>
  );
}
