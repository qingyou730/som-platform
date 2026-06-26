import { useState } from 'react';
import { Table, Button, Tag, Space } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined } from '../../components/ui/icons';
import { CredentialModal } from '../../components/operations/CredentialModal';
import { useCredentials, useDeleteCredential } from '../../hooks/useCredentials';
import type { Credential } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Modal, Input } from '../../components/ui/shadcn-compat';

export default function CredentialsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCredential, setEditingCredential] = useState<Credential | undefined>();
  const [nameSearch, setNameSearch] = useState('');

  const { credentials, total, isLoading, refetch } = useCredentials(page, pageSize, nameSearch);
  const deleteMutation = useDeleteCredential();

  const handleEdit = (record: Credential) => {
    setEditingCredential(record);
    setModalOpen(true);
  };

  const handleDelete = (record: Credential) => {
    Modal.confirm({
      title: '确认删除',
      content: `确认删除凭证 "${record.name}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deleteMutation.mutateAsync(record.id);
          message.success('凭证已删除');
          refetch();
        } catch {
          message.error('删除失败，请重试');
        }
      },
    });
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingCredential(undefined);
  };

  const handleSearch = (value: string) => {
    setNameSearch(value);
    setPage(1);
  };

  const columns: TableColumnsType<Credential> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: string) => (
        <Tag color={type === 'password' ? 'blue' : 'green'}>
          {type === 'password' ? '密码' : '私钥'}
        </Tag>
      ),
    },
    {
      title: '用户名',
      dataIndex: 'username',
      key: 'username',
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
      render: (_: unknown, record: Credential) => (
        <Space>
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
    <div className="page-shell">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">凭证管理</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          添加凭证
        </Button>
      </div>

      {/* Filter Bar */}
      <div
        className="flow-surface p-4 mb-4"
        style={{ borderColor: '#e4e4e7' }}
      >
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-gray-600">名称搜索:</span>
          <Input
            placeholder="输入凭证名称搜索"
            prefix={<SearchOutlined />}
            allowClear
            style={{ width: 240 }}
            value={nameSearch}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={credentials}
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
      {credentials.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p>暂无凭证</p>
          <p className="text-sm">点击上方按钮添加您的第一个 SSH 凭证</p>
        </div>
      )}

      {/* Modal */}
      <CredentialModal
        open={modalOpen}
        onClose={handleModalClose}
        editingCredential={editingCredential}
      />
    </div>
  );
}
