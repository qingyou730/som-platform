import { Table, Tag, Button, Space, Modal, message } from 'antd';
import { DeleteOutlined, EditOutlined } from '@ant-design/icons';
import { useServices, useServers } from '../hooks/useAssets';
import { ServiceForm } from './AssetForm';
import { useState } from 'react';
import type { Service } from '../services/assetApi';

const typeColors = {
  web: 'blue',
  database: 'purple',
  cache: 'cyan',
  queue: 'geekblue',
  storage: 'lime',
  other: 'default',
};

const typeLabels = {
  web: 'Web',
  database: '数据库',
  cache: '缓存',
  queue: '队列',
  storage: '存储',
  other: '其他',
};

const statusColors = {
  running: 'green',
  stopped: 'red',
  warning: 'orange',
  unknown: 'default',
};

const statusLabels = {
  running: '运行中',
  stopped: '已停止',
  warning: '告警',
  unknown: '未知',
};

export function ServiceTable() {
  const { services, isLoading, create, update, delete: deleteService, isCreating, isUpdating, isDeleting: _isDeleting } = useServices();
  const { servers } = useServers();
  const [formVisible, setFormVisible] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState<Service | null>(null);

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      render: (type: Service['type']) => (
        <Tag color={typeColors[type]}>{typeLabels[type]}</Tag>
      ),
    },
    {
      title: '端口',
      dataIndex: 'port',
      key: 'port',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: Service['status']) => (
        <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>
      ),
    },
    {
      title: '所属服务器',
      key: 'server',
      render: (_: unknown, record: Service) => record.server?.hostname || '-',
    },
    {
      title: '标签',
      key: 'tags',
      render: (_: unknown, record: Service) => (
        <>
          {record.tags?.map((tag) => (
            <Tag key={tag} className="mr-1">{tag}</Tag>
          ))}
        </>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Service) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingService(record);
              setFormVisible(true);
            }}
          />
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => {
              setServiceToDelete(record);
              setDeleteConfirmVisible(true);
            }}
          />
        </Space>
      ),
    },
  ];

  const handleCreate = () => {
    setEditingService(null);
    setFormVisible(true);
  };

  const handleEdit = (data: Partial<Service>) => {
    if (editingService) {
      update({ id: editingService.id, data }, {
        onSuccess: () => {
          message.success('服务更新成功');
          setFormVisible(false);
        },
      });
    } else {
      create(data, {
        onSuccess: () => {
          message.success('服务创建成功');
          setFormVisible(false);
        },
      });
    }
  };

  const handleDelete = () => {
    if (serviceToDelete) {
      deleteService(serviceToDelete.id, {
        onSuccess: () => {
          message.success('服务删除成功');
          setDeleteConfirmVisible(false);
        },
      });
    }
  };

  return (
    <>
      <div className="mb-4">
        <Button type="primary" onClick={handleCreate}>
          新增服务
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={services}
        loading={isLoading}
        rowKey="id"
        pagination={{ pageSize: 10 }}
      />

      <ServiceForm
        open={formVisible}
        service={editingService}
        servers={servers}
        onSubmit={handleEdit}
        onCancel={() => setFormVisible(false)}
        loading={isCreating || isUpdating}
      />

      <Modal
        title="确认删除"
        open={deleteConfirmVisible}
        onOk={handleDelete}
        onCancel={() => setDeleteConfirmVisible(false)}
        okText="确认删除"
        okButtonProps={{ danger: true }}
      >
        确认删除此服务？此操作不可撤销。
      </Modal>
    </>
  );
}