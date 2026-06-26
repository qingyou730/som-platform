import { Tag } from './ui/shadcn-compat';

interface StatusBadgeProps {
  status: 'pending' | 'approved' | 'rejected';
}

const statusConfig = {
  pending: { className: 'text-yellow-600 bg-yellow-50', text: '待审批' },
  approved: { className: 'text-green-600 bg-green-50', text: '已通过' },
  rejected: { className: 'text-red-600 bg-red-50', text: '已拒绝' },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status];
  return (
    <Tag className={config.className}>
      {config.text}
    </Tag>
  );
}
