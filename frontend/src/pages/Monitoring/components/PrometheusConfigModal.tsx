import { useEffect } from 'react';
import type { PrometheusConfig, CreatePrometheusConfigRequest } from '../../../api/prometheusConfig';
import { useCreatePrometheusConfig, useUpdatePrometheusConfig } from '../../../hooks/usePrometheusConfig';
import { notify as message } from '../../../lib/notify';
import { Modal, Form, Input, Select, Switch } from '../../../components/ui/shadcn-compat';

interface PrometheusConfigModalProps {
  open: boolean;
  onClose: () => void;
  editingConfig?: PrometheusConfig;
  onSuccess: () => void;
}

export function PrometheusConfigModal({ open, onClose, editingConfig, onSuccess }: PrometheusConfigModalProps) {
  const [form] = Form.useForm();
  const createMutation = useCreatePrometheusConfig();
  const updateMutation = useUpdatePrometheusConfig();

  const isLoading = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (open) {
      if (editingConfig) {
        form.setFieldsValue({
          name: editingConfig.name,
          environment: editingConfig.environment,
          url: editingConfig.url,
          grafanaUrl: editingConfig.grafanaUrl,
          description: editingConfig.description,
          isDefault: editingConfig.isDefault,
        });
      } else {
        form.resetFields();
        form.setFieldsValue({
          environment: 'dev',
          isDefault: false,
        });
      }
    }
  }, [open, editingConfig, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: CreatePrometheusConfigRequest = {
        name: values.name,
        environment: values.environment,
        url: values.url,
        grafanaUrl: values.grafanaUrl,
        description: values.description,
        isDefault: values.isDefault || false,
      };

      if (editingConfig) {
        await updateMutation.mutateAsync({ id: editingConfig.id, data });
      } else {
        await createMutation.mutateAsync(data);
      }
      onSuccess();
    } catch {
      message.error('提交失败，请重试');
    }
  };

  return (
    <Modal
      open={open}
      title={editingConfig ? '编辑 Prometheus 配置' : '创建 Prometheus 配置'}
      onCancel={onClose}
      onOk={handleSubmit}
      okText="确定"
      cancelText="取消"
      width={520}
      confirmLoading={isLoading}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="name"
          label="配置名称"
          rules={[{ required: true, message: '请输入配置名称' }, { max: 100, message: '名称不能超过100个字符' }]}
        >
          <Input placeholder="请输入配置名称" />
        </Form.Item>

        <Form.Item
          name="environment"
          label="环境"
          rules={[{ required: true, message: '请选择环境' }]}
        >
          <Select>
            <Select.Option value="dev">开发环境</Select.Option>
            <Select.Option value="staging">预发布环境</Select.Option>
            <Select.Option value="prod">生产环境</Select.Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="url"
          label="Prometheus URL"
          rules={[{ required: true, message: '请输入 Prometheus URL' }]}
        >
          <Input placeholder="http://prometheus:9090" />
        </Form.Item>

        <Form.Item
          name="grafanaUrl"
          label="Grafana 面板地址"
        >
          <Input placeholder="https://grafana.example.com/d/xxx?orgId=1&from=now-1h&to=now" />
        </Form.Item>

        <Form.Item
          name="description"
          label="描述"
        >
          <Input.TextArea rows={3} placeholder="可选描述信息" />
        </Form.Item>

        <Form.Item
          name="isDefault"
          label="设为默认"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
}
