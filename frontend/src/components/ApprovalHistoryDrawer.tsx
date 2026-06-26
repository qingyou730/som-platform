import { Timeline, Empty } from './ui/shadcn-compat';
import { useApprovalHistory } from '../hooks/useApprovalHistory';
import { Drawer } from './ui/shadcn-compat';

interface ApprovalHistoryDrawerProps {
  userId?: number | null;
  open: boolean;
  onClose: () => void;
}

export function ApprovalHistoryDrawer({ userId, open, onClose }: ApprovalHistoryDrawerProps) {
  const { records, isLoading } = useApprovalHistory(userId || 0);

  const getActionText = (action: string) => {
    return action === 'approve' ? '通过了申请' : '拒绝了申请';
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('zh-CN');
  };

  return (
    <Drawer
      title="审批历史"
      open={open}
      onClose={onClose}
      styles={{ wrapper: { width: 400 } }}
      loading={isLoading}
    >
      {records.length === 0 ? (
        <Empty description="暂无审批记录" />
      ) : (
        <Timeline
          items={records.map((record: { id: number; action: string; createdAt: string; reason?: string; admin: { username: string } }) => ({
            color: record.action === 'approve' ? 'green' : 'red',
            children: (
              <div>
                <div>{record.admin.username} {getActionText(record.action)}</div>
                <div className="text-gray-500 text-sm">{formatDate(record.createdAt)}</div>
                {record.reason && (
                  <div className="text-gray-600 text-sm mt-1">理由: {record.reason}</div>
                )}
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  );
}
