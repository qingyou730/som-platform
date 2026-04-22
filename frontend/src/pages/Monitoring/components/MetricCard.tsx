import { Card, Skeleton } from 'antd';

interface MetricCardProps {
  title: string;
  value: number | string;
  unit?: string;
  trend?: 'up' | 'down' | 'stable';
  status?: 'normal' | 'warning' | 'critical';
  loading?: boolean;
}

const statusColors = {
  normal: 'bg-green-50 text-green-700',
  warning: 'bg-yellow-50 text-yellow-700',
  critical: 'bg-red-50 text-red-700',
};

const trendIcons = {
  up: { icon: '↑', label: '上升' },
  down: { icon: '↓', label: '下降' },
  stable: { icon: '→', label: '稳定' },
};

export function MetricCard({ title, value, unit, trend, status = 'normal', loading }: MetricCardProps) {
  if (loading) {
    return (
      <Card className="h-full">
        <Skeleton active paragraph={{ rows: 2 }} />
      </Card>
    );
  }

  const trendInfo = trend ? trendIcons[trend] : null;

  return (
    <Card className="h-full">
      <div className="flex items-center justify-between">
        <span className="text-gray-500 text-sm">{title}</span>
        {trendInfo && (
          <span className="text-gray-400" aria-label={trendInfo.label}>
            {trendInfo.icon}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline">
        <span className={`text-2xl font-semibold ${statusColors[status].split(' ')[1]}`}>
          {typeof value === 'number' ? value.toFixed(1) : value}
        </span>
        {unit && <span className="ml-1 text-gray-400 text-sm">{unit}</span>}
      </div>
    </Card>
  );
}