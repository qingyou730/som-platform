import { useState } from 'react';
import { Select, Tag, Space, Button } from 'antd';
import { MetricCard } from './components/MetricCard';
import { GrafanaPanel } from './components/GrafanaPanel';
import { useMetrics } from './hooks/useMetrics';
import { useNavigate } from 'react-router-dom';

const ENV_OPTIONS = [
  { value: 'dev', label: '开发环境' },
  { value: 'staging', label: '预发布环境' },
  { value: 'prod', label: '生产环境' },
];

export default function MonitoringDashboard() {
  const [env, setEnv] = useState<'dev' | 'staging' | 'prod'>('prod');
  const { summary, isLoading, isLive } = useMetrics(env);
  const navigate = useNavigate();

  const getMetricStatus = (value: number, warningThreshold = 70, criticalThreshold = 90) => {
    if (value >= criticalThreshold) return 'critical';
    if (value >= warningThreshold) return 'warning';
    return 'normal';
  };

  const grafanaURL = `https://grafana.example.com/d/node-exporter?orgId=1&from=now-1h&to=now&panelId=1`;

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">监控看板</h1>
        <Space>
          <span className="text-gray-500">环境:</span>
          <Select
            value={env}
            onChange={setEnv}
            options={ENV_OPTIONS}
            style={{ width: 140 }}
          />
          <Tag color={isLive ? 'green' : 'gray'}>
            {isLive ? '实时更新已连接' : '实时更新已断开'}
          </Tag>
          <Button type="link" onClick={() => navigate('/monitoring/configs')}>
            配置 Prometheus
          </Button>
        </Space>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <MetricCard
          title="CPU 使用率"
          value={summary?.cpu || 0}
          unit="%"
          status={getMetricStatus(summary?.cpu || 0)}
          loading={isLoading}
        />
        <MetricCard
          title="内存使用率"
          value={summary?.memory || 0}
          unit="%"
          status={getMetricStatus(summary?.memory || 0)}
          loading={isLoading}
        />
        <MetricCard
          title="磁盘使用率"
          value={summary?.disk || 0}
          unit="%"
          status={getMetricStatus(summary?.disk || 0, 80, 95)}
          loading={isLoading}
        />
        <MetricCard
          title="网络流量"
          value={`${((summary?.networkRx || 0) / 1024 / 1024).toFixed(2)} / ${((summary?.networkTx || 0) / 1024 / 1024).toFixed(2)}`}
          unit="MB/s"
          status="normal"
          loading={isLoading}
        />
      </div>

      {/* Grafana Panel */}
      <GrafanaPanel url={grafanaURL} title="Grafana 看板" height={400} />

      {/* Last Updated */}
      <div className="mt-4 text-gray-400 text-sm text-right">
        最后更新: {new Date().toLocaleTimeString()}
      </div>
    </div>
  );
}