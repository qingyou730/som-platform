import { useState } from 'react';
import { Alert, Tag } from './ui/shadcn-compat';
import { NotificationOutlined } from './ui/icons';
import { useActiveAnnouncements, useMarkAsRead } from '../hooks/useAnnouncements';
import type { Announcement } from '../api/announcement';
import { Modal } from './ui/shadcn-compat';

// Priority configuration per D-02 and D-03/D-04
// REVIEW FIX (HIGH): urgent announcements use Modal for forced acknowledgment
const priorityConfig = {
  normal: {
    type: 'info' as const,
    color: '#1890ff',
    tagColor: 'blue',
    closable: true, // D-03: can be dismissed
    label: '普通',
  },
  high: {
    type: 'warning' as const,
    color: '#f59e0b',
    tagColor: 'orange',
    closable: true, // D-03: can be dismissed
    label: '重要',
  },
  urgent: {
    type: 'error' as const,
    color: '#ef4444',
    tagColor: 'red',
    closable: false, // D-04: cannot be closed, but requires Modal acknowledgment
    label: '紧急',
  },
};

export function AnnouncementBanner() {
  const { announcements, isLoading } = useActiveAnnouncements();
  const markAsReadMutation = useMarkAsRead();
  const [urgentModal, setUrgentModal] = useState<Announcement | null>(null);

  if (isLoading || !announcements.length) {
    return null;
  }

  // Separate urgent announcements from normal/high
  const urgentAnnouncements = announcements.filter(a => a.priority === 'urgent');
  const normalHighAnnouncements = announcements.filter(a => a.priority !== 'urgent');

  const handleClose = (id: number) => {
    markAsReadMutation.mutate(id);
  };

  const handleUrgentAcknowledge = (announcement: Announcement) => {
    // REVIEW FIX (HIGH): urgent announcements require explicit acknowledgment via Modal
    setUrgentModal(announcement);
  };

  const handleUrgentConfirm = () => {
    if (urgentModal) {
      markAsReadMutation.mutate(urgentModal.id);
      setUrgentModal(null);
    }
  };

  return (
    <>
      <div className="space-y-3 mb-6">
        {/* Normal and High priority announcements - closable banners */}
        {normalHighAnnouncements.map((announcement: Announcement) => {
          const config = priorityConfig[announcement.priority];
          return (
            <Alert
              key={announcement.id}
              type={config.type}
              closable={config.closable}
              showIcon
              icon={<NotificationOutlined />}
              title={
                <span style={{ borderLeft: `4px solid ${config.color}`, paddingLeft: 8, display: 'inline-block' }}>
                  <Tag color={config.tagColor}>{config.label}</Tag>
                  {announcement.title}
                </span>
              }
              description={announcement.content.substring(0, 100)}
              onClose={() => handleClose(announcement.id)}
              style={{ marginBottom: 0 }}
            />
          );
        })}

        {/* Urgent announcements - non-closable, click to show Modal */}
        {urgentAnnouncements.map((announcement: Announcement) => {
          const config = priorityConfig[announcement.priority];
          return (
            <Alert
              key={announcement.id}
              type={config.type}
              closable={false} // D-04: cannot be closed, but shows modal on click
              showIcon
              icon={<NotificationOutlined />}
              title={
                <span
                  style={{ borderLeft: `4px solid ${config.color}`, paddingLeft: 8, display: 'inline-block', cursor: 'pointer' }}
                  onClick={() => handleUrgentAcknowledge(announcement)}
                >
                  <Tag color={config.tagColor}>{config.label}</Tag>
                  {announcement.title}
                  <span style={{ marginLeft: 8, fontSize: 12, color: '#ef4444' }}>（点击查看）</span>
                </span>
              }
              description={announcement.content.substring(0, 100)}
              style={{ marginBottom: 0, cursor: 'pointer' }}
              onClick={() => handleUrgentAcknowledge(announcement)}
            />
          );
        })}
      </div>

      {/* REVIEW FIX (HIGH): Urgent announcement Modal - forced acknowledgment */}
      <Modal
        title={
          <span style={{ color: '#ef4444' }}>
            <NotificationOutlined style={{ marginRight: 8 }} />
            紧急公告
          </span>
        }
        open={!!urgentModal}
        onCancel={() => setUrgentModal(null)}
        footer={[
          <button
            key="acknowledge"
            onClick={handleUrgentConfirm}
            style={{
              backgroundColor: '#ef4444',
              color: 'white',
              border: 'none',
              padding: '8px 24px',
              borderRadius: 4,
              cursor: 'pointer',
            }}
          >
            已知晓
          </button>,
        ]}
        width={520}
      >
        {urgentModal && (
          <div>
            <div style={{ marginBottom: 16 }}>
              <Tag color="red" style={{ marginRight: 8 }}>紧急</Tag>
              <strong style={{ fontSize: 16 }}>{urgentModal.title}</strong>
            </div>
            <div
              style={{
                backgroundColor: '#fff1f0',
                borderLeft: '4px solid #ef4444',
                padding: 16,
                borderRadius: 4,
              }}
            >
              {urgentModal.content}
            </div>
            <div style={{ marginTop: 16, fontSize: 12, color: '#9ca3af' }}>
              发布时间: {new Date(urgentModal.createdAt).toLocaleString('zh-CN')}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
