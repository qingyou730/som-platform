import { Table, Tag, Button, Space } from '../../../components/ui/shadcn-compat';
import { useAlerts } from '../hooks/useAlerts';
import type { Alert } from '../services/alertApi';
import { AlertDetail } from './AlertDetail';
import { useState } from 'react';
import { notify as message } from '../../../lib/notify';

const severityColors = {
  critical: 'red',
  warning: 'orange',
  info: 'blue',
};

const statusColors = {
  firing: 'red',
  acknowledged: 'orange',
  resolved: 'green',
};

export function AlertList() {
  const [selectedAlert, setSelectedAlert] = useState<Alert | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);

  const { alerts, isLoading, updateStatus, isUpdating } = useAlerts();

  const columns = [
    {
      title: '告警名称',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: '严重程度',
      dataIndex: 'severity',
      key: 'severity',
      render: (severity: Alert['severity']) => (
        <Tag color={severityColors[severity]}>{severity}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: Alert['status']) => (
        <Tag color={statusColors[status]}>
          {status === 'firing' ? '活跃' : status === 'acknowledged' ? '已确认' : '已处理'}
        </Tag>
      ),
    },
    {
      title: '实例',
      key: 'instance',
      render: (_: unknown, record: Alert) => record.labels?.instance || '-',
    },
    {
      title: '开始时间',
      dataIndex: 'startsAt',
      key: 'startsAt',
      render: (time: string) => new Date(time).toLocaleString(),
    },
    {
      title: '已处理时间',
      key: 'resolvedAt',
      render: (_: unknown, record: Alert) =>
        record.resolvedAt ? new Date(record.resolvedAt).toLocaleString() : '-',
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Alert) => (
        <Space>
          {record.status === 'firing' && (
            <Button
              size="small"
              onClick={() => handleAcknowledge(record)}
              loading={isUpdating}
            >
              确认
            </Button>
          )}
          <Button
            size="small"
            onClick={() => handleResolve(record)}
            disabled={record.status === 'resolved'}
            loading={isUpdating}
          >
            标记已处理
          </Button>
          <Button size="small" onClick={() => showDetail(record)}>
            详情
          </Button>
        </Space>
      ),
    },
  ];

  const handleAcknowledge = (alert: Alert) => {
    updateStatus({ id: alert.id, status: 'acknowledged' }, {
      onSuccess: () => message.success('告警已确认'),
    });
  };

  const handleResolve = (alert: Alert) => {
    updateStatus({ id: alert.id, status: 'resolved' }, {
      onSuccess: () => message.success('告警已标记为处理'),
    });
  };

  const showDetail = (alert: Alert) => {
    setSelectedAlert(alert);
    setDetailVisible(true);
  };

  return (
    <>
      <Table
        columns={columns}
        dataSource={alerts}
        loading={isLoading}
        rowKey="id"
        pagination={{ pageSize: 10 }}
      />

      <AlertDetail
        alert={selectedAlert}
        visible={detailVisible}
        onClose={() => setDetailVisible(false)}
        onAcknowledge={handleAcknowledge}
        onResolve={handleResolve}
      />
    </>
  );
}
