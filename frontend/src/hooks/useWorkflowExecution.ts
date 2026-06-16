import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '../stores/authStore';
import type { WorkflowExecutionLog, WorkflowExecutionStatus } from '../types/workflow';
import { workflowApi } from '../api/workflow';

interface UseWorkflowExecutionOptions {
  executionId: number | null;
  onComplete?: (status: WorkflowExecutionStatus) => void;
}

function isTerminalStatus(nextStatus?: WorkflowExecutionStatus) {
  return nextStatus === 'completed' || nextStatus === 'failed';
}

export function useWorkflowExecution(options: UseWorkflowExecutionOptions) {
  const [logs, setLogs] = useState<WorkflowExecutionLog[]>([]);
  const [status, setStatus] = useState<WorkflowExecutionStatus>('pending');
  const [currentNodeId, setCurrentNodeId] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | undefined>(undefined);
  const isTerminalRef = useRef(false);
  const seenLogIdsRef = useRef(new Set<number | undefined>());
  const { accessToken } = useAuthStore();

  const markTerminal = useCallback((nextStatus: WorkflowExecutionStatus) => {
    isTerminalRef.current = true;
    options.onComplete?.(nextStatus);
    eventSourceRef.current?.close();
    setConnected(false);
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = undefined;
    }
  }, [options.onComplete]);

  // Connect to SSE endpoint
  const connect = useCallback(() => {
    if (!accessToken || !options.executionId || isTerminalRef.current) return;

    const url = `/api/v1/workflow-executions/${options.executionId}/logs?token=${accessToken}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.addEventListener('log', (e) => {
      const logEntry: WorkflowExecutionLog = JSON.parse(e.data);
      // Deduplicate by log id
      setLogs(prev => {
        if (logEntry.id && seenLogIdsRef.current.has(logEntry.id)) return prev;
        if (logEntry.id) seenLogIdsRef.current.add(logEntry.id);
        return [...prev, logEntry];
      });
    });

    eventSource.addEventListener('status', (e) => {
      const data = JSON.parse(e.data);
      const nextStatus = data.status as WorkflowExecutionStatus;
      setStatus(nextStatus);
      if (data.currentNodeId) {
        setCurrentNodeId(data.currentNodeId);
      }
      if (isTerminalStatus(nextStatus)) {
        markTerminal(nextStatus);
      }
    });

    eventSource.addEventListener('complete', (e) => {
      const data = JSON.parse(e.data);
      const nextStatus = data.status as WorkflowExecutionStatus;
      setStatus(nextStatus);
      markTerminal(nextStatus);
    });

    eventSource.addEventListener('result', (e) => {
      // result event is informational, no need for special handling
    });

    eventSource.onopen = () => {
      setConnected(true);
    };

    eventSource.onerror = () => {
      setConnected(false);
      eventSource.close();
      // Do NOT reconnect if execution is already terminal
      if (!isTerminalRef.current) {
        reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
      }
    };
  }, [accessToken, options.executionId, markTerminal]);

  useEffect(() => {
    isTerminalRef.current = false;
    seenLogIdsRef.current = new Set();
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  // Poll execution status periodically (fallback if SSE fails)
  useEffect(() => {
    if (!options.executionId || isTerminalRef.current) return;

    const pollStatus = async () => {
      if (isTerminalRef.current) return;
      try {
        const execution = await workflowApi.getExecution(options.executionId!);
        setStatus(execution.status);
        if (execution.currentNodeId) {
          setCurrentNodeId(execution.currentNodeId);
        }
        if (isTerminalStatus(execution.status)) {
          markTerminal(execution.status);
        }
      } catch {
        // Ignore polling errors
      }
    };

    const interval = setInterval(() => {
      if (isTerminalRef.current) {
        clearInterval(interval);
        return;
      }
      pollStatus();
    }, 2000);
    return () => clearInterval(interval);
  }, [options.executionId, markTerminal]);

  return {
    logs,
    status,
    currentNodeId,
    connected,
  };
}
