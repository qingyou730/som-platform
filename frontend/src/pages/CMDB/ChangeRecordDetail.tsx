import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Table, Tag, Typography, Button, Spin, Empty } from '../../components/ui/shadcn-compat';
import { ArrowLeftOutlined, ReloadOutlined } from '../../components/ui/icons';
import { cmdbApi, type ChangeRecord } from '../../api/cmdb';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions } from '../../components/ui/shadcn-compat';

const { Title, Text } = Typography;

const ACTION_LABELS: Record<string, string> = {
  create: '创建', update: '更新', delete: '删除', relate: '关联', import: '导入',
};

const ACTION_COLORS: Record<string, string> = {
  create: 'green', update: 'blue', delete: 'red', relate: 'orange', import: 'purple',
};

const TARGET_LABELS: Record<string, string> = {
  model: '模型', instance: '实例', relation: '关联', topology: '拓扑', migration: '迁移',
};

export default function ChangeRecordDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [record, setRecord] = useState<ChangeRecord | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await cmdbApi.getChangeRecord(parseInt(id));
      setRecord(res.record);
      setItems(res.items || []);
    } catch {
      message.error('加载失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  if (loading) return <div className="p-6 flex justify-center"><Spin size="large" /></div>;
  if (!record) return <div className="p-6"><Empty description="记录不存在" /></div>;

  return (
    <div className="page-shell">
      <div className="mb-4">
        <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate('/cmdb/changes')}>
          返回变更记录
        </Button>
        <div className="flex justify-between items-center mt-2">
          <Title level={4} className="!mb-0">变更详情 #{record.id}</Title>
          <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
        </div>
      </div>

      <Card title="基本信息" className="mb-4">
        <Descriptions column={2}>
          <Descriptions.Item label="操作人">{record.operator}</Descriptions.Item>
          <Descriptions.Item label="操作类型">
            <Tag color={ACTION_COLORS[record.action]}>{ACTION_LABELS[record.action] || record.action}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="目标类型">{TARGET_LABELS[record.targetType] || record.targetType}</Descriptions.Item>
          <Descriptions.Item label="目标名称">{record.targetName || '-'}</Descriptions.Item>
          <Descriptions.Item label="目标ID">{record.targetId || '-'}</Descriptions.Item>
          <Descriptions.Item label="时间">{new Date(record.createdAt).toLocaleString()}</Descriptions.Item>
        </Descriptions>
      </Card>

      {items.length > 0 && (
        <Card title={`字段变更明细 (${items.length})`}>
          <Table
            dataSource={items}
            rowKey="id"
            pagination={false}
            columns={[
              { title: '字段', dataIndex: 'fieldName', width: 200,
                render: (v: string) => <Text strong>{v}</Text>,
              },
              {
                title: '旧值', dataIndex: 'oldValue', width: 300,
                render: (v: string) => v ? <Text type="secondary" delete>{v}</Text> : '-',
              },
              {
                title: '新值', dataIndex: 'newValue', width: 300,
                render: (v: string) => v ? <Text style={{ color: '#16a34a' }}>{v}</Text> : '-',
              },
            ]}
          />
        </Card>
      )}

      {record.detail && Object.keys(record.detail).length > 0 && (
        <Card title="额外信息" className="mt-4">
          <pre className="text-sm bg-gray-100 p-4 rounded">
            {JSON.stringify(record.detail, null, 2)}
          </pre>
        </Card>
      )}
    </div>
  );
}
