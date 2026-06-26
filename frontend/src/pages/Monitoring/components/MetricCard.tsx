import { Card, Skeleton } from '../../../components/ui/shadcn-compat';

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
    text: 'text-[#16a34a]',
    bg: 'bg-[#dcfce7]',
    bar: 'bg-[#06b6d4]',
    label: '正常',
  },
  warning: {
    text: 'text-[#f59e0b]',
    bg: 'bg-[#fef3c7]',
    bar: 'bg-[#f59e0b]',
    label: '关注',
  },
  critical: {
    text: 'text-[#ef4444]',
    bg: 'bg-[#fff5f7]',
    bar: 'bg-[#ef4444]',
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
      <div className={`h-0.5 w-10 rounded-sm ${tone.bar} mb-3`} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-500 text-xs font-medium">{title}</span>
        <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${tone.bg} ${tone.text}`}>
          {tone.label}
        </span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <div className="flex items-baseline">
          <span className={`text-xl font-semibold leading-none ${tone.text}`}>
            {typeof value === 'number' ? value.toFixed(1) : value}
          </span>
          {unit && <span className="ml-1 text-slate-400 text-xs">{unit}</span>}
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
