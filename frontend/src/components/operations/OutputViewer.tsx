import { SyncOutlined } from '@ant-design/icons';
import type { HostExecution } from '../../api/operations';

const STATUS_CONFIG: Record<string, { dotColor: string; textColor: string; label: string }> = {
  pending: { dotColor: 'bg-gray-400', textColor: 'text-gray-400', label: '等待中' },
  running: { dotColor: 'bg-yellow-400', textColor: 'text-yellow-400', label: '执行中' },
  success: { dotColor: 'bg-green-500', textColor: 'text-green-500', label: '成功' },
  failed: { dotColor: 'bg-red-500', textColor: 'text-red-500', label: '失败' },
  cancelled: { dotColor: 'bg-gray-400', textColor: 'text-gray-400', label: '已取消' },
};

interface OutputViewerProps {
  hostExecutions: HostExecution[];
  isConnected?: boolean;
}

export function OutputViewer({ hostExecutions, isConnected }: OutputViewerProps) {
  if (hostExecutions.length === 0) {
    return (
      <div className="text-center text-gray-500 py-8">
        <p>暂无执行结果</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {hostExecutions.map((he) => {
        const config = STATUS_CONFIG[he.status] || STATUS_CONFIG.pending;

        return (
          <div
            key={he.id}
            className="rounded-lg overflow-hidden border border-gray-700 shadow-lg"
            style={{ backgroundColor: '#1e1e1e' }}
          >
            {/* Terminal Title Bar */}
            <div
              className="flex items-center justify-between px-4 py-2 border-b border-gray-700"
              style={{ backgroundColor: '#2d2d2d' }}
            >
              <div className="flex items-center gap-3">
                {/* Terminal title */}
                <span className="text-gray-300 text-sm font-mono">
                  root@{(he.hostName || `host-${he.hostId}`).toLowerCase().replace(/\s+/g, '-')}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {/* Status dot */}
                <span className={`w-2 h-2 rounded-full ${config.dotColor} ${he.status === 'running' ? 'animate-pulse' : ''}`} />
                {/* Status label */}
                <span className={`text-xs font-medium ${config.textColor}`}>
                  {config.label}
                </span>
                {/* Exit code */}
                {he.exitCode !== undefined && (
                  <span className="text-xs font-mono text-gray-400">
                    exit: {he.exitCode}
                  </span>
                )}
                {/* Connection indicator */}
                {isConnected && he.status === 'running' && (
                  <span className="text-xs text-blue-400 flex items-center gap-1">
                    <SyncOutlined spin className="text-xs" />
                    实时
                  </span>
                )}
              </div>
            </div>

            {/* Terminal Content */}
            <div className="p-4">
              {/* Error message */}
              {he.errorMsg && (
                <div className="mb-3 p-2 rounded bg-red-900/30 border border-red-800 text-red-300 text-sm font-mono">
                  <span className="text-red-500 mr-2">error:</span>
                  {he.errorMsg}
                </div>
              )}

              {/* Time info */}
              {he.startedAt && (
                <div className="mb-3 text-xs text-gray-500 font-mono">
                  开始: {new Date(he.startedAt).toLocaleString('zh-CN')}
                  {he.finishedAt && (
                    <> → 结束: {new Date(he.finishedAt).toLocaleString('zh-CN')}</>
                  )}
                </div>
              )}

              {/* Output area */}
              <div
                className="rounded bg-black/50 border border-gray-700 p-3 max-h-80 overflow-auto"
              >
                <pre className="font-mono text-sm text-green-400 whitespace-pre-wrap break-all">
                  {he.output || <span className="text-gray-500">(无输出)</span>}
                </pre>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
