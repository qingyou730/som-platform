import { useQuery } from '@tanstack/react-query';
import { monitoringApi, type MetricSummary } from '../services/monitoringApi';
import { useSSE } from '../../../hooks/useSSE';
import { useState, useCallback } from 'react';

export function useMetrics(env: 'dev' | 'staging' | 'prod', instance?: string) {
  const [liveMetrics, setLiveMetrics] = useState<Partial<MetricSummary>>({});

  // 静态指标查询（30秒轮询）
  const { data: summary, isLoading, error, refetch } = useQuery({
    queryKey: ['metrics', 'summary', env, instance],
    queryFn: () => monitoringApi.getMetricSummary(env, instance),
    refetchInterval: 30000,
  });

  // SSE实时更新
  const handleSSEMessage = useCallback((msg: { event: string; data: unknown }) => {
    if (msg.event === 'metrics') {
      setLiveMetrics((prev) => ({ ...prev, ...(msg.data as Partial<MetricSummary>) }));
    }
  }, []);

  useSSE('/sse/metrics', handleSSEMessage);

  return {
    summary: summary || liveMetrics,
    isLoading,
    error,
    refetch,
    isLive: Object.keys(liveMetrics).length > 0,
  };
}