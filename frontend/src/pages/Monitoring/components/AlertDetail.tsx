import { Tag, Space, Button } from '../../../components/ui/shadcn-compat';
import type { Alert } from '../services/alertApi';
import { Descriptions, Modal } from '../../../components/ui/shadcn-compat';

interface AlertDetailProps {
  alert: Alert | null;
  visible: boolean;
  onClose: () => void;
  onAcknowledge: (alert: Alert) => void;
  onResolve: (alert: Alert) => void;
}

const severityColors = {
  critical: 'red',
  warning: 'orange',
  info: 'blue',
};

const statusLabels = {
  firing: '活跃',
  acknowledged: '已确认',
  resolved: '已处理',
};

export function AlertDetail({ alert, visible, onClose, onAcknowledge, onResolve }: AlertDetailProps) {
  if (!alert) return null;

  return (
    <Modal
      title="告警详情"
      open={visible}
      onCancel={onClose}
      footer={
        <Space>
          {alert.status === 'firing' && (
            <Button type="primary" onClick={() => onAcknowledge(alert)}>
              确认
            </Button>
          )}
          {alert.status !== 'resolved' && (
            <Button onClick={() => onResolve(alert)}>标记已处理</Button>
          )}
          <Button onClick={onClose}>关闭</Button>
        </Space>
      }
    >
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label="告警名称">{alert.name}</Descriptions.Item>
        <Descriptions.Item label="严重程度">
          <Tag color={severityColors[alert.severity]}>{alert.severity}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="状态">
          <Tag color={alert.status === 'firing' ? 'red' : alert.status === 'acknowledged' ? 'orange' : 'green'}>
            {statusLabels[alert.status]}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label="实例">{alert.labels?.instance || '-'}</Descriptions.Item>
        <Descriptions.Item label="开始时间">
          {new Date(alert.startsAt).toLocaleString()}
        </Descriptions.Item>
        {alert.acknowledgedAt && (
          <Descriptions.Item label="确认时间">
            {new Date(alert.acknowledgedAt).toLocaleString()}
          </Descriptions.Item>
        )}
        {alert.resolvedAt && (
          <Descriptions.Item label="处理时间">
            {new Date(alert.resolvedAt).toLocaleString()}
          </Descriptions.Item>
        )}
        <Descriptions.Item label="标签">
          {Object.entries(alert.labels || {}).map(([k, v]) => (
            <Tag key={k} className="mr-1">{k}: {v}</Tag>
          ))}
        </Descriptions.Item>
        {alert.annotations?.description && (
          <Descriptions.Item label="描述">{alert.annotations.description}</Descriptions.Item>
        )}
      </Descriptions>
    </Modal>
  );
}
