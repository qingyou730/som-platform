import { useState } from 'react';
import { Card, Button, Space, Spin } from '../../../components/ui/shadcn-compat';
import { ReloadOutlined, ExportOutlined } from '../../../components/ui/icons';
import { notify as message } from '../../../lib/notify';

interface GrafanaPanelProps {
  url: string;
  currentGrafanaUrl?: string;
  title?: string;
  height?: number;
}

export function GrafanaPanel({ url, currentGrafanaUrl, title = 'Grafana 看板', height = 400 }: GrafanaPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const iframeUrl = currentGrafanaUrl || url || null;
  const showIframe = !!iframeUrl;

  const handleJump = () => {
    const jumpUrl = currentGrafanaUrl || url;
    if (!jumpUrl) {
      message.warning('未配置 Grafana 地址');
      return;
    }
    window.open(jumpUrl, '_blank');
  };

  const handleRefresh = () => {
    setLoading(true);
    setError(false);
    // Force iframe reload by updating key
  };

  return (
    <Card
      title={title}
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            刷新
          </Button>
          <Button icon={<ExportOutlined />} onClick={handleJump}>
            跳转 Grafana
          </Button>
        </Space>
      }
    >
      {error ? (
        <div className="flex items-center justify-center" style={{ height }}>
          <span className="text-red-500">Grafana 加载失败，请稍后重试</span>
        </div>
      ) : showIframe ? (
        <div style={{ position: 'relative', height }}>
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-white z-10">
              <Spin />
            </div>
          )}
          <iframe
            src={iframeUrl!}
            className="w-full border border-gray-200 rounded"
            style={{ height, borderRadius: '8px' }}
            title={title}
            allow="fullscreen"
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setError(true);
            }}
          />
        </div>
      ) : (
        <div className="flex items-center justify-center" style={{ height }}>
          <span className="text-gray-400">未配置 Grafana 地址</span>
        </div>
      )}
    </Card>
  );
}