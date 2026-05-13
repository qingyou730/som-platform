import { Table, Tag, Button, Space, Modal, message } from 'antd';
import { DeleteOutlined, EditOutlined, ServerOutlined } from '@ant-design/icons';
import { useServers } from '../hooks/useAssets';
import { ServerForm } from './AssetForm';
import { useState } from 'react';
import type { Server } from '../services/assetApi';

const statusColors = {
  online: 'green',
  offline: 'red',
  maintenance: 'orange',
};

const statusLabels = {
  online: '在线',
  offline: '离线',
  maintenance: '维护中',
};

export function ServerTable() {
  const { servers, isLoading, create, update, delete: deleteServer, isCreating, isUpdating, isDeleting: _isDeleting } = useServers();
  const [formVisible, setFormVisible] = useState(false);
  const [editingServer, setEditingServer] = useState<Server | null>(null);
  const [deleteConfirmVisible, setDeleteConfirmVisible] = useState(false);
  const [serverToDelete, setServerToDelete] = useState<Server | null>(null);

  const columns = [
    {
      title: '主机名',
      dataIndex: 'hostname',
      key: 'hostname',
    },
    {
      title: 'IP',
      dataIndex: 'ip',
      key: 'ip',
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: Server['status']) => (
        <Tag color={statusColors[status]}>{statusLabels[status]}</Tag>
      ),
    },
    {
      title: '机房',
      dataIndex: 'idc',
      key: 'idc',
    },
    {
      title: '标签',
      key: 'tags',
      render: (_: unknown, record: Server) => (
        <>
          {record.tags?.map((tag) => (
            <Tag key={tag} className="mr-1">{tag}</Tag>
          ))}
        </>
      ),
    },
    {
      title: '服务数',
      key: 'services',
      render: (_: unknown, record: Server) => record.services?.length || 0,
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Server) => (
        <Space>
          <Button
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingServer(record);
              setFormVisible(true);
            }}
          />
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => {
              setServerToDelete(record);
              setDeleteConfirmVisible(true);
            }}
          />
        </Space>
      ),
    },
  ];

  const handleCreate = () => {
    setEditingServer(null);
    setFormVisible(true);
  };

  const handleEdit = (data: Partial<Server>) => {
    if (editingServer) {
      update({ id: editingServer.id, data }, {
        onSuccess: () => {
          message.success('服务器更新成功');
          setFormVisible(false);
        },
      });
    } else {
      create(data, {
        onSuccess: () => {
          message.success('服务器创建成功');
          setFormVisible(false);
        },
      });
    }
  };

  const handleDelete = () => {
    if (serverToDelete) {
      deleteServer(serverToDelete.id, {
        onSuccess: () => {
          message.success('服务器删除成功');
          setDeleteConfirmVisible(false);
        },
      });
    }
  };

  return (
    <>
      <div className="mb-4">
        <Button type="primary" onClick={handleCreate}>
          新增服务器
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={servers}
        loading={isLoading}
        rowKey="id"
        pagination={{ pageSize: 10 }}
        locale={{
          emptyText: (
            <div className="text-center text-gray-500 py-12">
              <ServerOutlined style={{ fontSize: 48, color: '#bfbfbf' }} className="mb-4 block" />
              <p className="text-lg font-medium mb-2">暂无服务器</p>
              <p className="text-sm">点击上方按钮添加您的第一台服务器</p>
            </div>
          ),
        }}
      />

      <ServerForm
        open={formVisible}
        server={editingServer}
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
        确认删除此服务器？此操作不可撤销。
      </Modal>
    </>
  );
}