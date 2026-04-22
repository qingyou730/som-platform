import { useEffect, useRef, useCallback } from 'react';
import { useAuthStore } from '../stores/authStore';

interface SSEMessage {
  event: string;
  data: unknown;
}

export function useSSE(endpoint: string, onMessage: (msg: SSEMessage) => void) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | undefined>(undefined);
  const { accessToken } = useAuthStore();

  const connect = useCallback(() => {
    if (!accessToken) return;

    const baseURL = '/api/v1';
    const url = `${baseURL}${endpoint}?token=${accessToken}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.addEventListener('alert', (e) => {
      onMessage({ event: 'alert', data: JSON.parse(e.data) });
    });

    eventSource.addEventListener('metrics', (e) => {
      onMessage({ event: 'metrics', data: JSON.parse(e.data) });
    });

    eventSource.addEventListener('ping', () => {
      // heartbeat
    });

    eventSource.onerror = () => {
      eventSource.close();
      reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
    };
  }, [endpoint, onMessage, accessToken]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  return { reconnect: connect };
}