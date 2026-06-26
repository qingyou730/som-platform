import { useState, useEffect } from 'react';
import { Tag, Space, Button, Card } from '../../components/ui/shadcn-compat';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { MetricCard } from './components/MetricCard';
import { GrafanaPanel } from './components/GrafanaPanel';
import { useMetrics } from './hooks/useMetrics';
import { useNavigate } from 'react-router-dom';
import { monitoringApi } from './services/monitoringApi';
import { notify as message } from '../../lib/notify';
import { Select, Input } from '../../components/ui/shadcn-compat';

const ENV_OPTIONS = [
  { value: 'dev', label: '开发环境' },
  { value: 'staging', label: '预发布环境' },
  { value: 'prod', label: '生产环境' },
];

interface ChartData {
  name: string;
  value: number;
  instance?: string;
}

export default function MonitoringDashboard() {
  const [env, setEnv] = useState<'dev' | 'staging' | 'prod'>('dev');
  const [instance, setInstance] = useState<string>('');
  const [instances, setInstances] = useState<string[]>([]);
  const [grafanaUrl, setGrafanaUrl] = useState('');
  const [promql, setPromql] = useState('');
  const [queryResult, setQueryResult] = useState<any>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const { summary, isLoading, isLive } = useMetrics(env, instance || undefined);
  const navigate = useNavigate();

  // Fetch Grafana URL when environment changes
  useEffect(() => {
    monitoringApi.getGrafanaURL(env).then(url => setGrafanaUrl(url));
  }, [env]);

  // Fetch instances when environment changes
  useEffect(() => {
    setInstance('');
    monitoringApi.getInstances(env).then(setInstances).catch(() => setInstances([]));
  }, [env]);

  const getMetricStatus = (value: number, warningThreshold = 70, criticalThreshold = 90) => {
    if (value >= criticalThreshold) return 'critical';
    if (value >= warningThreshold) return 'warning';
    return 'normal';
  };

  const executeQuery = async () => {
    if (!promql.trim()) {
      message.warning('请输入 PromQL 查询语句');
      return;
    }
    setQueryLoading(true);
    try {
      const result = await monitoringApi.queryPrometheus(promql, env);
      setQueryResult(result);

      // Transform result to chart data
      if (result?.data?.result) {
        const data = result.data.result.map((r: any, idx: number) => {
          const metric = r.metric || {};
          // Use instance as name if available, otherwise use index
          const name = metric.instance || metric.job || `Series ${idx + 1}`;
          const value = parseFloat(r.value?.[1]) || 0;
          return { name, value, instance: metric.instance };
        });
        setChartData(data);
      } else {
        setChartData([]);
      }
    } catch (err) {
      message.error('查询失败');
      setQueryResult(null);
      setChartData([]);
    } finally {
      setQueryLoading(false);
    }
  };

  const instanceOptions = [
    { value: '', label: '全部机器 (平均)' },
    ...instances.map(i => ({ value: i, label: i })),
  ];

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">监控看板</h1>
          <p className="page-subtitle">查看核心资源指标、PromQL 查询结果和 Grafana 入口。</p>
        </div>
        <Space className="page-actions">
          <span className="text-gray-500">环境:</span>
          <Select
            value={env}
            onChange={setEnv}
            options={ENV_OPTIONS}
            style={{ width: 140 }}
          />
          <span className="text-gray-500">目标:</span>
          <Select
            value={instance}
            onChange={setInstance}
            options={instanceOptions}
            style={{ width: 200 }}
            placeholder="选择机器"
            allowClear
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
      <GrafanaPanel
        url=""
        currentGrafanaUrl={grafanaUrl}
        title="Grafana 看板"
        height={400}
      />

      {/* PromQL Query Panel */}
      <Card title="PromQL 查询">
        <Space orientation="vertical" style={{ width: '100%' }} size="middle">
          <Input.Search
            placeholder="输入 PromQL 查询语句，如: node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100"
            value={promql}
            onChange={(e) => setPromql(e.target.value)}
            onSearch={executeQuery}
            enterButton="查询"
            loading={queryLoading}
            size="large"
          />
          {chartData.length > 0 && (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-30} textAnchor="end" />
                <YAxis />
                <Tooltip formatter={(value) => [Number(value).toFixed(2), 'Value']} />
                <Bar dataKey="value" fill="#18181b" />
              </BarChart>
            </ResponsiveContainer>
          )}
          {queryResult && chartData.length === 0 && (
            <pre className="bg-gray-100 p-4 rounded overflow-auto max-h-64">
              {JSON.stringify(queryResult, null, 2)}
            </pre>
          )}
        </Space>
      </Card>

      {/* Last Updated */}
      <div className="text-gray-400 text-sm text-right">
        最后更新: {new Date().toLocaleTimeString()}
      </div>
    </div>
  );
}
