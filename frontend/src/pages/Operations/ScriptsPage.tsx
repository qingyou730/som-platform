import { useState } from 'react';
import { Table, Button, Tag, Space } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined } from '../../components/ui/icons';
import { ScriptModal } from '../../components/operations/ScriptModal';
import { useScripts, useDeleteScript } from '../../hooks/useScripts';
import type { Script } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Modal, Input, Select } from '../../components/ui/shadcn-compat';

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

const INTERPRETER_OPTIONS = [
  { value: 'bash', label: 'Bash' },
  { value: 'sh', label: 'Shell' },
  { value: 'python3', label: 'Python3' },
];

export default function ScriptsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingScript, setEditingScript] = useState<Script | undefined>();
  const [nameSearch, setNameSearch] = useState('');
  const [interpreterFilter, setInterpreterFilter] = useState<string | undefined>();

  const { scripts, total, isLoading, refetch } = useScripts(page, pageSize, interpreterFilter, nameSearch);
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

  const handleSearch = (value: string) => {
    setNameSearch(value);
    setPage(1);
  };

  const handleInterpreterChange = (value: string | undefined) => {
    setInterpreterFilter(value);
    setPage(1);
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
    <div className="page-shell">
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

      {/* Filter Bar */}
      <div
        className="flow-surface p-4 mb-4"
        style={{ borderColor: '#e4e4e7' }}
      >
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">名称:</span>
            <Input
              placeholder="搜索脚本名称"
              prefix={<SearchOutlined />}
              allowClear
              style={{ width: 200 }}
              value={nameSearch}
              onChange={(e) => handleSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">解释器:</span>
            <Select
              placeholder="选择解释器"
              style={{ width: 140 }}
              allowClear
              value={interpreterFilter}
              onChange={handleInterpreterChange}
              options={INTERPRETER_OPTIONS}
            />
          </div>
        </div>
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
