import { useState } from 'react';
import { Table, Button, Tag, Space, Modal, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { ScriptModal } from '../../components/operations/ScriptModal';
import { useScripts, useDeleteScript } from '../../hooks/useScripts';
import type { Script } from '../../api/operations';

const INTERPRETER_COLORS: Record<string, string> = {
  bash: 'green',
  sh: 'blue',
  python3: 'orange',
};

const INTERPRETER_LABELS: Record<string, string> = {
  bash: 'Bash',
  sh: 'Shell',
  python3: 'Python3',
};

export default function ScriptsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingScript, setEditingScript] = useState<Script | undefined>();

  const { scripts, total, isLoading, refetch } = useScripts(page, pageSize);
  const deleteMutation = useDeleteScript();

  const handleEdit = (record: Script) => {
    setEditingScript(record);
    setModalOpen(true);
  };

  const handleDelete = (record: Script) => {
    Modal.confirm({
      title: '确认删除',
      content: `确认删除脚本 "${record.name}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deleteMutation.mutateAsync(record.id);
          message.success('脚本已删除');
          refetch();
        } catch {
          message.error('删除失败，请重试');
        }
      },
    });
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingScript(undefined);
  };

  const columns: TableColumnsType<Script> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '解释器',
      dataIndex: 'interpreter',
      key: 'interpreter',
      render: (interpreter: string) => (
        <Tag color={INTERPRETER_COLORS[interpreter] || 'default'}>
          {INTERPRETER_LABELS[interpreter] || interpreter}
        </Tag>
      ),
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
      render: (_: unknown, record: Script) => (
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
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">脚本管理</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          上传脚本
        </Button>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={scripts}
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
      {scripts.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p>暂无脚本</p>
          <p className="text-sm">点击上方按钮上传您的第一个运维脚本</p>
        </div>
      )}

      {/* Modal */}
      <ScriptModal
        open={modalOpen}
        onClose={handleModalClose}
        editingScript={editingScript}
      />
    </div>
  );
}
