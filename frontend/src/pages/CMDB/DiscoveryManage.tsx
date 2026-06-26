import { useState, useEffect } from 'react';
import { Card, Table, Button, Tag, Space, Typography, Popconfirm } from '../../components/ui/shadcn-compat';
import { PlusOutlined, DeleteOutlined, SyncOutlined, ReloadOutlined } from '../../components/ui/icons';
import { cmdbApi } from '../../api/cmdb';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, Select, Switch } from '../../components/ui/shadcn-compat';

const { Title, Text } = Typography;

export default function DiscoveryManage() {
  const [sources, setSources] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [syncing, setSyncing] = useState<number | null>(null);
  const [form] = Form.useForm();

  const loadSources = async () => {
    setLoading(true);
    try {
      const data = await cmdbApi.listDiscoverySources();
      setSources(Array.isArray(data) ? data : []);
    } catch { setSources([]); }
    finally { setLoading(false); }
  };

  const loadHistory = async () => {
    try {
      const data = await cmdbApi.listDiscoveryHistory();
      setHistory(Array.isArray(data) ? data : []);
    } catch { setHistory([]); }
  };

  useEffect(() => { loadSources(); loadHistory(); }, []);

  const handleCreate = async () => {
    const values = await form.validateFields();
    try {
      await cmdbApi.createDiscoverySource(values);
      message.success('创建成功');
      setModalOpen(false);
      form.resetFields();
      loadSources();
    } catch (e: any) {
      message.error(e?.response?.data?.message || '创建失败');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await cmdbApi.deleteDiscoverySource(id);
      message.success('删除成功');
      loadSources();
    } catch { message.error('删除失败'); }
  };

  const handleSync = async (id: number) => {
    setSyncing(id);
    try {
      const result = await cmdbApi.syncDiscoverySource(id);
      message.success(`同步完成: 发现${result.itemsFound}个, 新增${result.itemsCreated}个`);
      loadSources();
      loadHistory();
    } catch (e: any) {
      message.error(e?.response?.data?.message || '同步失败');
    } finally {
      setSyncing(null);
    }
  };

  const statusColors: Record<string, string> = {
    success: 'green', failed: 'red', running: 'blue',
  };

  return (
    <div className="page-shell">
      <div className="mb-4 flex justify-between items-center">
        <div>
          <Title level={4} className="!mb-1">自动发现</Title>
          <Text type="secondary">配置自动化数据源，定期同步配置实例到 CMDB</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => { loadSources(); loadHistory(); }}>刷新</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setModalOpen(true); }}>
            新建发现源
          </Button>
        </Space>
      </div>

      <Card title="发现源配置" className="mb-4">
        <Table
          dataSource={sources}
          rowKey="id"
          loading={loading}
          pagination={false}
          columns={[
            { title: '名称', dataIndex: 'name', width: 200 },
            {
              title: '类型', dataIndex: 'sourceType', width: 120,
              render: (v: string) => {
                const labels: Record<string, string> = { k8s: 'K8s集群', prometheus: 'Prometheus', ssh: 'SSH' };
                return <Tag>{labels[v] || v}</Tag>;
              },
            },
            { title: '目标模型', dataIndex: 'targetModel', width: 120 },
            {
              title: '启用', dataIndex: 'isEnabled', width: 80,
              render: (v: boolean) => <Switch checked={v} size="small" disabled />,
            },
            {
              title: '上次同步', dataIndex: 'lastSyncAt', width: 180,
              render: (v: string) => v ? new Date(v).toLocaleString() : '从未同步',
            },
            {
              title: '操作', width: 180,
              render: (_: any, record: any) => (
                <Space>
                  <Button
                    size="small"
                    icon={<SyncOutlined />}
                    loading={syncing === record.id}
                    onClick={() => handleSync(record.id)}
                  >
                    同步
                  </Button>
                  <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
                    <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Card title="同步历史（最近50条）">
        <Table
          dataSource={history}
          rowKey="id"
          pagination={{ pageSize: 10, showSizeChanger: true, showTotal: t => `共 ${t} 条` }}
          columns={[
            { title: '来源ID', dataIndex: 'sourceId', width: 80 },
            {
              title: '状态', dataIndex: 'status', width: 100,
              render: (v: string) => (
                <Tag color={statusColors[v] || 'default'}>
                  {v === 'success' ? '成功' : v === 'failed' ? '失败' : '运行中'}
                </Tag>
              ),
            },
            { title: '发现数量', dataIndex: 'itemsFound', width: 100 },
            { title: '新增', dataIndex: 'itemsCreated', width: 80 },
            { title: '更新', dataIndex: 'itemsUpdated', width: 80 },
            {
              title: '开始时间', dataIndex: 'startedAt', width: 180,
              render: (v: string) => v ? new Date(v).toLocaleString() : '-',
            },
            {
              title: '错误信息', dataIndex: 'errorMessage', ellipsis: true,
              render: (v: string) => v || '-',
            },
          ]}
        />
      </Card>

      <Modal
        title="新建发现源"
        open={modalOpen}
        onOk={handleCreate}
        onCancel={() => setModalOpen(false)}
        okText="创建"
        cancelText="取消"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如：生产环境K8s" />
          </Form.Item>
          <Form.Item name="sourceType" label="类型" rules={[{ required: true, message: '请选择类型' }]}>
            <Select options={[
              { value: 'k8s', label: 'K8s集群' },
              { value: 'prometheus', label: 'Prometheus' },
              { value: 'ssh', label: 'SSH' },
            ]} />
          </Form.Item>
          <Form.Item name="targetModel" label="目标模型" rules={[{ required: true }]}>
            <Input placeholder="server / pod / application" />
          </Form.Item>
          <Form.Item name="isEnabled" label="启用" valuePropName="checked" initialValue={true}>
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
