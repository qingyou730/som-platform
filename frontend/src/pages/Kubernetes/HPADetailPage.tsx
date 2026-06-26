import { useState } from 'react';
import { Table, Tag, Button, Skeleton } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type UpdateHPARequest } from '../../api/kubernetes';
import { ArrowLeftOutlined, EditOutlined, CheckOutlined, CloseOutlined } from '../../components/ui/icons';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, InputNumber, Form, Tabs } from '../../components/ui/shadcn-compat';

export default function HPADetailPage() {
  const { namespace: urlNamespace = '', name = '' } = useParams<{ namespace: string; name: string }>();
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>() || {};
  const namespace = selectedNamespace || urlNamespace;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [isEditing, setIsEditing] = useState(false);
  const [form] = Form.useForm();

  const {
    data: hpaDetail,
    isLoading,
  } = useQuery({
    queryKey: ['hpa', selectedClusterId, namespace, name],
    queryFn: () => k8sApi.getHPA(selectedClusterId!, namespace, name),
    enabled: !!selectedClusterId && !!namespace && !!name,
  });

  const updateMutation = useMutation({
    mutationFn: (data: UpdateHPARequest) =>
      k8sApi.updateHPA(selectedClusterId!, namespace, name, data),
    onSuccess: () => {
      message.success('HPA 更新成功');
      setIsEditing(false);
      queryClient.invalidateQueries({ queryKey: ['hpa', selectedClusterId, namespace, name] });
    },
    onError: (err: any) => {
      message.error(err?.response?.data?.message || '更新失败，请重试');
    },
  });

  const handleEdit = () => {
    if (!hpaDetail) return;
    form.setFieldsValue({
      minReplicas: hpaDetail.minReplicas,
      maxReplicas: hpaDetail.maxReplicas,
      targetCPUPercent: hpaDetail.targetCPUPercent,
      targetMemoryPercent: hpaDetail.targetMemoryPercent,
    });
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
    form.resetFields();
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      // Validation: min <= max
      if (values.minReplicas !== undefined && values.maxReplicas !== undefined) {
        if (values.minReplicas > values.maxReplicas) {
          message.error('最小副本数不能大于最大副本数');
          return;
        }
      }
      updateMutation.mutate(values);
    } catch {
      // Validation failed
    }
  };

  // Events table columns
  const eventColumns: TableColumnsType<any> = [
    {
      title: '时间',
      dataIndex: 'timestamp',
      key: 'timestamp',
      width: 180,
      render: (ts: string) => ts ? new Date(ts).toLocaleString('zh-CN') : '-',
    },
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 100,
      render: (type: string) => (
        <Tag color={type === 'Warning' ? 'gold' : 'default'}>{type}</Tag>
      ),
    },
    {
      title: '原因',
      dataIndex: 'reason',
      key: 'reason',
      width: 150,
    },
    {
      title: '消息',
      dataIndex: 'message',
      key: 'message',
    },
  ];

  // Conditions table columns
  const conditionColumns: TableColumnsType<any> = [
    {
      title: '类型',
      dataIndex: 'type',
      key: 'type',
      width: 150,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={status === 'True' ? 'green' : 'default'}>{status}</Tag>
      ),
    },
    {
      title: '最后过渡时间',
      dataIndex: 'lastTransitionTime',
      key: 'lastTransitionTime',
      width: 180,
      render: (ts: string) => ts ? new Date(ts).toLocaleString('zh-CN') : '-',
    },
    {
      title: '原因',
      dataIndex: 'reason',
      key: 'reason',
      width: 150,
    },
    {
      title: '消息',
      dataIndex: 'message',
      key: 'message',
    },
  ];

  const hpa = hpaDetail;
  const conditions = hpa?.conditions || [];
  const events = hpa?.events || [];

  const tabItems = [
    {
      key: 'overview',
      label: '概览',
      children: (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-4">
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="最小副本数">
                  {hpa?.minReplicas ?? '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="最大副本数">
                  {hpa?.maxReplicas ?? '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="当前副本">
                  {hpa?.currentReplicas ?? '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
            <Card size="small">
              <Skeleton loading={isLoading} active>
                <Descriptions.Item label="目标副本">
                  {hpa?.desiredReplicas ?? '-'}
                </Descriptions.Item>
              </Skeleton>
            </Card>
          </div>

          {/* Edit Form */}
          <Card
            title={isEditing ? '编辑 HPA' : 'HPA 配置'}
            size="small"
            extra={
              !isEditing && (
                <Button
                  type="primary"
                  icon={<EditOutlined />}
                  onClick={handleEdit}
                >
                  编辑
                </Button>
              )
            }
          >
            <Skeleton loading={isLoading} active>
              {isEditing ? (
                <Form form={form} layout="vertical">
                  <div className="grid grid-cols-2 gap-4">
                    <Form.Item
                      name="minReplicas"
                      label="最小副本数"
                      rules={[{ type: 'number', min: 1, max: 100, message: '范围: 1-100' }]}
                    >
                      <InputNumber style={{ width: '100%' }} min={1} max={100} />
                    </Form.Item>
                    <Form.Item
                      name="maxReplicas"
                      label="最大副本数"
                      rules={[{ type: 'number', min: 1, max: 1000, message: '范围: 1-1000' }]}
                    >
                      <InputNumber style={{ width: '100%' }} min={1} max={1000} />
                    </Form.Item>
                    <Form.Item
                      name="targetCPUPercent"
                      label="目标 CPU (%)"
                      rules={[{ type: 'number', min: 0, max: 100, message: '范围: 0-100' }]}
                    >
                      <InputNumber style={{ width: '100%' }} min={0} max={100} />
                    </Form.Item>
                    <Form.Item
                      name="targetMemoryPercent"
                      label="目标内存 (%)"
                      rules={[{ type: 'number', min: 0, max: 100, message: '范围: 0-100' }]}
                    >
                      <InputNumber style={{ width: '100%' }} min={0} max={100} />
                    </Form.Item>
                  </div>
                  <div className="flex justify-end gap-2 mt-4">
                    <Button icon={<CloseOutlined />} onClick={handleCancel}>
                      取消
                    </Button>
                    <Button
                      type="primary"
                      icon={<CheckOutlined />}
                      onClick={handleSave}
                      loading={updateMutation.isPending}
                    >
                      保存
                    </Button>
                  </div>
                </Form>
              ) : (
                <Descriptions column={2}>
                  <Descriptions.Item label="最小副本数">
                    {hpa?.minReplicas ?? '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label="最大副本数">
                    {hpa?.maxReplicas ?? '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label="目标 CPU (%)">
                    {hpa?.targetCPUPercent ? `${hpa.targetCPUPercent}%` : '-'}
                  </Descriptions.Item>
                  <Descriptions.Item label="目标内存 (%)">
                    {hpa?.targetMemoryPercent ? `${hpa.targetMemoryPercent}%` : '-'}
                  </Descriptions.Item>
                </Descriptions>
              )}
            </Skeleton>
          </Card>

          {/* Scale Target */}
          <Card title="关联 Deployment" size="small">
            <Skeleton loading={isLoading} active>
              <Descriptions column={1}>
                <Descriptions.Item label="Kind">
                  {hpa?.scaleTargetRef?.kind || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="Name">
                  {hpa?.scaleTargetRef?.name || '-'}
                </Descriptions.Item>
                <Descriptions.Item label="API Version">
                  {hpa?.scaleTargetRef?.apiVersion || '-'}
                </Descriptions.Item>
              </Descriptions>
            </Skeleton>
          </Card>

          {/* Conditions */}
          <Card title="扩缩容条件" size="small">
            <Skeleton loading={isLoading} active>
              {conditions.length > 0 ? (
                <Table
                  columns={conditionColumns}
                  dataSource={conditions}
                  rowKey="type"
                  pagination={false}
                  size="small"
                />
              ) : (
                <div className="text-center text-gray-400 py-8">暂无条件</div>
              )}
            </Skeleton>
          </Card>

          {/* Events */}
          <Card title="历史事件" size="small">
            <Skeleton loading={isLoading} active>
              {events.length > 0 ? (
                <Table
                  columns={eventColumns}
                  dataSource={events}
                  rowKey={(_, i) => i?.toString() || ''}
                  pagination={false}
                  size="small"
                />
              ) : (
                <div className="text-center text-gray-400 py-8">暂无事件</div>
              )}
            </Skeleton>
          </Card>
        </div>
      ),
    },
  ];

  return (
    <div className="p-6">
      {/* Page Header */}
      <div className="flex items-center gap-4 mb-6">
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate(-1)}
        >
          返回
        </Button>
        <h1 className="text-2xl font-semibold">HPA 详情</h1>
      </div>

      {/* Tabs */}
      <Tabs items={tabItems} />
    </div>
  );
}
