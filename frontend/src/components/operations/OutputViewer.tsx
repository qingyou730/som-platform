import { Card, Tag, Collapse, Badge } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined, SyncOutlined } from '@ant-design/icons';
import type { HostExecution } from '../../api/operations';

const STATUS_CONFIG: Record<string, { color: string; icon: React.ReactNode; label: string }> = {
  pending: { color: 'default', icon: <ClockCircleOutlined />, label: '等待中' },
  running: { color: 'processing', icon: <SyncOutlined spin />, label: '执行中' },
  success: { color: 'success', icon: <CheckCircleOutlined />, label: '成功' },
  failed: { color: 'error', icon: <CloseCircleOutlined />, label: '失败' },
  cancelled: { color: 'default', icon: <CloseCircleOutlined />, label: '已取消' },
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
          <Card key={he.id} size="small" className="shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="font-medium">{he.hostName || `主机 ${he.hostId}`}</span>
                <Badge status={config.color as 'success' | 'processing' | 'error' | 'default' | 'warning'} />
                <Tag icon={config.icon} color={config.color}>
                  {config.label}
                </Tag>
                {isConnected && he.status === 'running' && (
                  <Tag color="blue" className="ml-2">实时更新中</Tag>
                )}
              </div>
              {he.exitCode !== undefined && he.exitCode !== 0 && (
                <span className="text-sm text-red-500">退出码: {he.exitCode}</span>
              )}
              {he.exitCode !== undefined && he.exitCode === 0 && (
                <span className="text-sm text-green-500">退出码: {he.exitCode}</span>
              )}
            </div>

            {he.startedAt && (
              <div className="text-xs text-gray-400 mb-2">
                开始: {new Date(he.startedAt).toLocaleString('zh-CN')}
                {he.finishedAt && ` → 结束: ${new Date(he.finishedAt).toLocaleString('zh-CN')}`}
              </div>
            )}

            {he.errorMsg && (
              <div className="text-sm text-red-500 mb-2">
                错误: {he.errorMsg}
              </div>
            )}

            <Collapse
              items={[{
                key: 'output',
                label: '输出',
                children: (
                  <pre className="font-mono text-sm bg-gray-100 p-3 rounded max-h-72 overflow-auto whitespace-pre-wrap">
                    {he.output || '(无输出)'}
                  </pre>
                ),
              }]}
            />
          </Card>
        );
      })}
    </div>
  );
}
