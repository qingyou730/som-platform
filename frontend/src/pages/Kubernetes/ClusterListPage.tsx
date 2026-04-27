import { useState } from 'react';
import { Table, Button, Space, Tag, Modal, message } from 'antd';
import type { TableColumnsType } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { clusterApi, type Cluster } from '../../api/kubernetes';

interface ClusterListPageProps {
  isModalOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ClusterListPage({ isModalOpen, onClose, onSuccess }: ClusterListPageProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['clusters', page, pageSize],
    queryFn: () => clusterApi.list(page, pageSize),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => clusterApi.delete(id),
    onSuccess: () => {
      message.success('集群已删除');
      queryClient.invalidateQueries({ queryKey: ['clusters'] });
    },
    onError: () => {
      message.error('删除失败，请重试');
    },
  });

  const handleDelete = (record: Cluster) => {
    Modal.confirm({
      title: '确认删除集群',
      content: `确认删除集群 "${record.name}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        await deleteMutation.mutateAsync(record.id);
      },
    });
  };

  const handleModalClose = () => {
    onClose();
  };

  const handleModalSuccess = () => {
    onSuccess();
    onClose();
  };

  const columns: TableColumnsType<Cluster> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 160,
    },
    {
      title: '标签',
      dataIndex: 'labels',
      key: 'labels',
      width: 200,
      render: (labels: string[]) => (
        <Space size={4} wrap>
          {labels?.map((label) => (
            <Tag key={label} color="blue">
              {label}
            </Tag>
          )) || '-'}
        </Space>
      ),
    },
    {
      title: 'API Server',
      dataIndex: 'server',
      key: 'server',
      width: 240,
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 80,
      render: (status: 'online' | 'offline' | 'pending') => {
        if (status === 'online') {
          return <Tag color="green">在线</Tag>;
        }
        if (status === 'offline') {
          return <Tag color="default">已离线</Tag>;
        }
        return <Tag color="gold">pending</Tag>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: Cluster) => (
        <Space>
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

  const clusters = data?.items || [];
  const total = data?.total || 0;

  return (
    <>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">集群管理</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={onSuccess}
        >
          添加集群
        </Button>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={clusters}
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
      {clusters.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无集群</p>
          <p className="text-sm">点击上方按钮添加您的第一个 Kubernetes 集群</p>
        </div>
      )}
    </>
  );
}
