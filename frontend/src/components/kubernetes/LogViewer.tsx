import { useState, useEffect, useRef } from 'react';
import { Button, Space } from '../ui/shadcn-compat';
import { CopyOutlined, ReloadOutlined } from '../ui/icons';
import { useLogStream, type LogLine } from '../../hooks/useLogStream';
import { notify as message } from '../../lib/notify';
import { Modal, Select, InputNumber, Switch } from '../ui/shadcn-compat';

interface LogViewerProps {
  open: boolean;
  onClose: () => void;
  clusterId: number;
  namespace: string;
  pod: string;
  containers: string[];
}

const TIME_RANGE_OPTIONS = [
  { value: '900', label: '最近 15 分钟', seconds: 900 },
  { value: '3600', label: '最近 1 小时', seconds: 3600 },
  { value: '21600', label: '最近 6 小时', seconds: 21600 },
  { value: '86400', label: '最近 24 小时', seconds: 86400 },
];

export default function LogViewer({ open, onClose, clusterId, namespace, pod, containers }: LogViewerProps) {
  const [selectedContainer, setSelectedContainer] = useState<string>('');
  const [timeRange, setTimeRange] = useState<string>('3600');
  const [tailLines, setTailLines] = useState<number>(100);
  const [follow, setFollow] = useState<boolean>(true);
  const logContentRef = useRef<HTMLPreElement>(null);
  const isAutoScrollingRef = useRef<boolean>(true);

  // Initialize selected container
  useEffect(() => {
    if (containers.length > 0 && !selectedContainer) {
      setSelectedContainer(containers[0]);
    }
  }, [containers, selectedContainer]);

  const sinceSeconds = parseInt(timeRange, 10);

  const { logs, connected, error, clearLogs } = useLogStream({
    clusterId,
    namespace,
    pod,
    container: selectedContainer || undefined,
    tailLines,
    sinceSeconds,
    follow,
  });

  // Auto-scroll to bottom when new logs arrive
  useEffect(() => {
    if (isAutoScrollingRef.current && logContentRef.current) {
      logContentRef.current.scrollTop = logContentRef.current.scrollHeight;
    }
  }, [logs]);

  // Handle scroll to detect if user scrolled up
  const handleScroll = () => {
    if (!logContentRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logContentRef.current;
    // If user scrolled away from bottom, disable auto-scroll
    isAutoScrollingRef.current = scrollHeight - scrollTop - clientHeight < 50;
  };

  const handleCopyLogs = async () => {
    const text = logs.map(l => l.timestamp ? `[${l.timestamp}] ${l.content}` : l.content).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      message.success('日志已复制');
    } catch {
      message.error('复制失败');
    }
  };

  const handleRefresh = () => {
    clearLogs();
  };

  const handleClose = () => {
    setSelectedContainer('');
    setTimeRange('3600');
    setTailLines(100);
    setFollow(true);
    clearLogs();
    onClose();
  };

  const renderLogLine = (line: LogLine, index: number) => {
    const content = line.timestamp ? (
      <>
        <span className="text-gray-400">[{line.timestamp}] </span>
        <span className={line.isStderr ? 'text-red-500' : ''}>{line.content}</span>
      </>
    ) : (
      <span className={line.isStderr ? 'text-red-500' : ''}>{line.content}</span>
    );
    return (
      <div key={index} className="whitespace-pre-wrap break-all">
        {content}
      </div>
    );
  };

  return (
    <Modal
      title={
        <Space>
          <span>容器日志</span>
          <span className="text-sm font-normal text-gray-500">- {pod}</span>
          {connected && <span className="text-xs text-green-500">● 实时</span>}
        </Space>
      }
      open={open}
      onCancel={handleClose}
      width={900}
      footer={
        <div className="flex justify-between">
          <Button icon={<CopyOutlined />} onClick={handleCopyLogs}>
            复制
          </Button>
          <Button onClick={handleClose}>关闭</Button>
        </div>
      }
      styles={{ body: { height: '60vh', overflow: 'auto' } }}
    >
      {/* Controls */}
      <div className="flex items-center gap-4 mb-4 pb-4 border-b border-gray-200">
        {/* Container selector */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">容器:</span>
          <Select
            value={selectedContainer || undefined}
            onChange={setSelectedContainer}
            placeholder="选择容器"
            style={{ minWidth: 150 }}
            options={containers.map(c => ({ value: c, label: c }))}
          />
        </div>

        {/* Time range */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">时间范围:</span>
          <Select
            value={timeRange}
            onChange={(val) => {
              setTimeRange(val);
            }}
            style={{ minWidth: 140 }}
            options={TIME_RANGE_OPTIONS}
          />
        </div>

        {/* Tail lines */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">尾行数:</span>
          <InputNumber
            value={tailLines}
            onChange={(val) => setTailLines(val ?? 100)}
            min={1}
            max={1000}
            style={{ width: 80 }}
          />
        </div>

        {/* Follow toggle */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">实时刷新:</span>
          <Switch checked={follow} onChange={setFollow} />
        </div>

        {/* Refresh button */}
        <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
          刷新
        </Button>
      </div>

      {/* Error state */}
      {error && (
        <div className="text-red-500 text-sm mb-2">
          连接错误: {error}
        </div>
      )}

      {/* Log content */}
      <pre
        ref={logContentRef}
        onScroll={handleScroll}
        className="font-mono text-sm bg-white text-gray-700 p-4 rounded h-full overflow-auto"
        style={{ minHeight: '300px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}
      >
        {logs.length === 0 ? (
          <span className="text-gray-500">暂无日志</span>
        ) : (
          logs.map((line, i) => renderLogLine(line, i))
        )}
      </pre>
    </Modal>
  );
}
