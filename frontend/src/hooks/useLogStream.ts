import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';

interface UseLogStreamOptions {
  clusterId: number;
  namespace: string;
  pod: string;
  container?: string;
  tailLines?: number;
  sinceSeconds?: number;
  follow?: boolean;
}

export interface LogLine {
  timestamp?: string;
  content: string;
  isStderr?: boolean;
}

export function useLogStream(options: UseLogStreamOptions) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | undefined>(undefined);
  const { accessToken } = useAuthStore();

  const connect = useCallback(() => {
    if (!accessToken || !options.clusterId || !options.pod) return;

    // Build URL using k8sApi pattern
    const url = `/api/v1/k8s/clusters/${options.clusterId}/namespaces/${options.namespace}/pods/${options.pod}/logs/stream?token=${accessToken}`
      + `&tailLines=${options.tailLines || 100}`
      + (options.container ? `&container=${options.container}` : '')
      + (options.sinceSeconds ? `&sinceSeconds=${options.sinceSeconds}` : '');

    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.addEventListener('log', (e) => {
      const data = e.data;
      // Parse timestamp from log line if present
      const line: LogLine = { content: data };
      // K8s log format: timestamp + content
      const timestampMatch = data.match(/^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s*(.*)$/);
      if (timestampMatch) {
        line.timestamp = timestampMatch[1];
        line.content = timestampMatch[2];
      }
      setLogs(prev => [...prev.slice(-999), line]); // Keep last 1000 lines
    });

    eventSource.onopen = () => {
      setConnected(true);
      setError(null);
    };

    eventSource.onerror = () => {
      setConnected(false);
      eventSource.close();
      // Reconnect after 3 seconds
      reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
    };
  }, [accessToken, options.clusterId, options.namespace, options.pod, options.container, options.tailLines, options.sinceSeconds]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  const clearLogs = useCallback(() => {
    setLogs([]);
  }, []);

  return { logs, connected, error, clearLogs };
}
