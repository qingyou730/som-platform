import { useState } from 'react';
import { Table, Button, Tag, Space } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '../../components/ui/icons';
import { AnnouncementModal } from './AnnouncementModal';
import { useAnnouncements, useDeleteAnnouncement } from '../../hooks/useAnnouncementsAdmin';
import type { Announcement } from '../../api/announcement';
import { notify as message } from '../../lib/notify';
import { Modal } from '../../components/ui/shadcn-compat';

// Priority tag colors
const priorityColors: Record<string, string> = {
  normal: 'blue',
  high: 'orange',
  urgent: 'red',
};

const priorityLabels: Record<string, string> = {
  normal: '普通',
  high: '重要',
  urgent: '紧急',
};

export default function AnnouncementsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | undefined>();

  const { announcements, total, isLoading, refetch } = useAnnouncements(page, pageSize);
  const deleteMutation = useDeleteAnnouncement();

  const handleEdit = (record: Announcement) => {
    setEditingAnnouncement(record);
    setModalOpen(true);
  };

  const handleDelete = (record: Announcement) => {
    Modal.confirm({
      title: '确认删除',
      content: `确认删除公告 "${record.title}"？此操作不可撤销。`,
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await deleteMutation.mutateAsync(record.id);
          message.success('公告已删除');
          refetch();
        } catch {
          message.error('删除失败，请重试');
        }
      },
    });
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingAnnouncement(undefined);
  };

  const columns: TableColumnsType<Announcement> = [
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      render: (priority: string) => (
        <Tag color={priorityColors[priority]}>{priorityLabels[priority]}</Tag>
      ),
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
    },
    {
      title: '发布时间',
      dataIndex: 'startTime',
      key: 'startTime',
      render: (time: string | null) => time ? new Date(time).toLocaleString('zh-CN') : '-',
    },
    {
      title: '过期时间',
      dataIndex: 'expiredAt',
      key: 'expiredAt',
      render: (time: string | null) => time ? new Date(time).toLocaleString('zh-CN') : '-',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Announcement) => (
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
        <h1 className="text-2xl font-semibold">系统公告</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          创建公告
        </Button>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={announcements}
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
      {announcements.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p>暂无公告</p>
          <p className="text-sm">点击上方按钮创建您的第一条系统公告</p>
        </div>
      )}

      {/* Modal */}
      <AnnouncementModal
        open={modalOpen}
        onClose={handleModalClose}
        editingAnnouncement={editingAnnouncement}
        onSuccess={() => {
          message.success(editingAnnouncement ? '公告已更新' : '公告已创建');
          refetch();
          handleModalClose();
        }}
      />
    </div>
  );
}
