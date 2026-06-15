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
  normal: {
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
    bar: 'bg-emerald-500',
    label: '正常',
  },
  warning: {
    text: 'text-amber-700',
    bg: 'bg-amber-50',
    bar: 'bg-amber-500',
    label: '关注',
  },
  critical: {
    text: 'text-red-700',
    bg: 'bg-red-50',
    bar: 'bg-red-500',
    label: '异常',
  },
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
  const tone = statusColors[status];

  return (
    <Card className="h-full overflow-hidden">
      <div className={`h-1 w-16 rounded-full ${tone.bar} mb-4`} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-500 text-sm font-medium">{title}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tone.bg} ${tone.text}`}>
          {tone.label}
        </span>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="flex items-baseline">
          <span className={`text-3xl font-bold leading-none ${tone.text}`}>
            {typeof value === 'number' ? value.toFixed(1) : value}
          </span>
          {unit && <span className="ml-1.5 text-slate-400 text-sm">{unit}</span>}
        </div>
        {trendInfo && (
          <span className="text-slate-400" aria-label={trendInfo.label}>
            {trendInfo.icon}
          </span>
        )}
      </div>
    </Card>
  );
}
