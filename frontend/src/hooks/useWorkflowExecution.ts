import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import type { WorkflowExecution, WorkflowExecutionLog, WorkflowExecutionStatus } from '../types/workflow';
import { workflowApi } from '../api/workflow';

interface UseWorkflowExecutionOptions {
  executionId: number | null;
  onComplete?: (status: WorkflowExecutionStatus) => void;
}

export function useWorkflowExecution(options: UseWorkflowExecutionOptions) {
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>([]);
  const [status, setStatus] = useState<WorkflowExecutionStatus>('pending');
  const [currentNodeId, setCurrentNodeId] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | undefined>(undefined);
  const { accessToken } = useAuthStore();

  // Connect to SSE endpoint
  const connect = useCallback(() => {
    if (!accessToken || !options.executionId) return;

    const url = `/api/v1/executions/${options.executionId}/logs?token=${accessToken}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.addEventListener('log', (e) => {
      const logEntry: WorkflowExecutionLog = JSON.parse(e.data);
      setLogs(prev => [...prev, logEntry]);
    });

    eventSource.addEventListener('status', (e) => {
      // {"status": "running", "currentNodeId": 1}
      const data = JSON.parse(e.data);
      setStatus(data.status as WorkflowExecutionStatus);
      if (data.currentNodeId) {
        setCurrentNodeId(data.currentNodeId);
      }
    });

    eventSource.addEventListener('complete', (e) => {
      // {"status": "completed", "result": "..."}
      const data = JSON.parse(e.data);
      setStatus(data.status as WorkflowExecutionStatus);
      options.onComplete?.(data.status);
      eventSource.close();
      setConnected(false);
    });

    eventSource.onopen = () => {
      setConnected(true);
    };

    eventSource.onerror = () => {
      setConnected(false);
      eventSource.close();
      // Reconnect after 3 seconds
      reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
    };
  }, [accessToken, options.executionId, options.onComplete]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  // Poll execution status periodically
  useEffect(() => {
    if (!options.executionId) return;

    const pollStatus = async () => {
      try {
        const execution = await workflowApi.getExecution(options.executionId);
        setStatus(execution.status);
        if (execution.currentNodeId) {
          setCurrentNodeId(execution.currentNodeId);
        }
        if (execution.status === 'completed' || execution.status === 'failed') {
          options.onComplete?.(execution.status);
        }
      } catch {
        // Ignore polling errors
      }
    };

    const interval = setInterval(pollStatus, 2000);
    return () => clearInterval(interval);
  }, [options.executionId, options.onComplete]);

  return {
    logs,
    status,
    currentNodeId,
    connected,
  };
}