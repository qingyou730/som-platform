import { useState } from 'react';
import { Table, Button, Space, Popconfirm, Tag } from '../../../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '../../../components/ui/icons';
import { PrometheusConfigModal } from './PrometheusConfigModal';
import { usePrometheusConfigs, useDeletePrometheusConfig } from '../../../hooks/usePrometheusConfig';
import type { PrometheusConfig } from '../../../api/prometheusConfig';
import { notify as message } from '../../../lib/notify';

const ENV_COLOR: Record<string, string> = {
  dev: 'blue',
  staging: 'orange',
  prod: 'red',
};

export default function PrometheusConfigPage() {
  const { configs, isLoading, refetch } = usePrometheusConfigs();
  const deleteMutation = useDeletePrometheusConfig();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<PrometheusConfig | undefined>();

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync(id);
      message.success('删除成功');
    } catch {
      message.error('删除失败，请重试');
    }
  };

  const handleSuccess = () => {
    setModalOpen(false);
    setEditingConfig(undefined);
    refetch();
  };

  const columns = [
    {
      title: '配置名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '环境',
      dataIndex: 'environment',
      key: 'environment',
      render: (env: string) => {
        const labels: Record<string, string> = { dev: '开发环境', staging: '预发布环境', prod: '生产环境' };
        return <Tag color={ENV_COLOR[env] || 'default'}>{labels[env] || env}</Tag>;
      },
    },
    {
      title: 'Prometheus URL',
      dataIndex: 'url',
      key: 'url',
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      render: (desc?: string) => desc || '-',
    },
    {
      title: '默认',
      dataIndex: 'isDefault',
      key: 'isDefault',
      render: (isDefault: boolean) => (isDefault ? <Tag color="green">是</Tag> : <Tag>否</Tag>),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (t: string) => new Date(t).toLocaleString('zh-CN'),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: PrometheusConfig) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingConfig(record);
              setModalOpen(true);
            }}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除"
            description="删除后无法恢复，确定要删除吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确认"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Prometheus 配置管理</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingConfig(undefined);
            setModalOpen(true);
          }}
        >
          添加配置
        </Button>
      </div>
      <Table
        columns={columns}
        dataSource={configs}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 10 }}
      />
      <PrometheusConfigModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingConfig(undefined);
        }}
        editingConfig={editingConfig}
        onSuccess={handleSuccess}
      />
    </div>
  );
}
