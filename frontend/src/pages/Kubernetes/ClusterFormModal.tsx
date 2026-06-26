import { useState } from 'react';
import { Tag, Button, Space } from '../../components/ui/shadcn-compat';
import { CheckCircleOutlined, CloseCircleOutlined } from '../../components/ui/icons';
import { useMutation } from '@tanstack/react-query';
import { clusterApi, type CreateClusterRequest, type HealthResult } from '../../api/kubernetes';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input } from '../../components/ui/shadcn-compat';

interface ClusterFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface TestResult {
  status: 'online' | 'offline';
  error?: string;
}

export default function ClusterFormModal({ isOpen, onClose, onSuccess }: ClusterFormModalProps) {
  const [form] = Form.useForm();
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [labelInput, setLabelInput] = useState('');
  const [labels, setLabels] = useState<string[]>([]);

  const createMutation = useMutation({
    mutationFn: (data: CreateClusterRequest) => clusterApi.create(data),
    onSuccess: () => {
      message.success('集群已添加');
      form.resetFields();
      setLabels([]);
      setTestResult(null);
      onSuccess();
      onClose();
    },
    onError: () => {
      message.error('添加失败，请重试');
    },
  });

  const testMutation = useMutation({
    mutationFn: (kubeconfig: string) => clusterApi.testKubeconfig(kubeconfig),
    onSuccess: (data: HealthResult) => {
      setTestResult(data);
      setTesting(false);
    },
    onError: (err: any) => {
      setTestResult({ status: 'offline', error: err.message || '测试失败' });
      setTesting(false);
    },
  });

  // Note: Test connectivity for unsaved cluster is handled inline
  // The test button tests the kubeconfig before saving

  const handleAddLabel = () => {
    const value = labelInput.trim();
    if (value && !labels.includes(value)) {
      setLabels([...labels, value]);
      form.setFieldsValue({ labels: [...labels, value] });
    }
    setLabelInput('');
  };

  const handleRemoveLabel = (tag: string) => {
    setLabels(labels.filter((l) => l !== tag));
    form.setFieldsValue({ labels: labels.filter((l) => l !== tag) });
  };

  const handleLabelInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddLabel();
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const data: CreateClusterRequest = {
        name: values.name,
        labels: labels,
        kubeconfig: values.kubeconfig,
      };

      await createMutation.mutateAsync(data);
    } catch (err) {
      // Form validation error or API error
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    form.resetFields();
    setLabels([]);
    setTestResult(null);
    onClose();
  };

  return (
    <Modal
      open={isOpen}
      onCancel={handleClose}
      title="添加集群"
      width={520}
      footer={null}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
      >
        <Form.Item
          name="name"
          label="集群名称"
          rules={[
            { required: true, message: '请输入集群名称' },
            { min: 1, max: 64, message: '名称长度需在1-64个字符之间' },
          ]}
        >
          <Input placeholder="例如: 生产环境集群" />
        </Form.Item>

        <Form.Item label="标签">
          <Space direction="vertical" style={{ width: '100%' }}>
            <Space wrap>
              {labels.map((tag) => (
                <Tag
                  key={tag}
                  closable
                  onClose={() => handleRemoveLabel(tag)}
                  color="blue"
                >
                  {tag}
                </Tag>
              ))}
            </Space>
            <Input
              placeholder="输入标签后按 Enter 添加 (例如: env:prod)"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={handleLabelInputKeyDown}
              style={{ width: 200 }}
            />
          </Space>
        </Form.Item>

        <Form.Item
          name="kubeconfig"
          label="Kubeconfig"
          rules={[
            { required: true, message: '请输入 kubeconfig 内容' },
          ]}
        >
          <Input.TextArea
            placeholder="apiVersion: v1
clusters:
- cluster:
    certificate-authority-data: LS0tLS1...
    server: https://kubernetes.example.com:6443
  name: kubernetes
contexts:
- context:
    cluster: kubernetes
    user: kubernetes-admin
  name: kubernetes-admin@kubernetes
current-context: kubernetes-admin@kubernetes
kind: Config
preferences: {}
users:
- name: kubernetes-admin
  user:
    token: LS0tLS1..."
            rows={10}
            style={{ resize: 'vertical', fontFamily: 'monospace' }}
          />
        </Form.Item>

        {/* Test button and hint */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <span style={{ fontSize: 12, color: '#9ca3af' }}>点击"测试"验证 kubeconfig 配置</span>
          <Button
            onClick={() => {
              const kubeconfig = form.getFieldValue('kubeconfig');
              if (!kubeconfig) {
                message.warning('请先输入 kubeconfig 内容');
                return;
              }
              setTesting(true);
              testMutation.mutate(kubeconfig);
            }}
            loading={testing}
            icon={<CheckCircleOutlined />}
          >
            测试连接
          </Button>
        </div>

        {/* Test result display */}
        {testResult && (
          <div style={{ marginBottom: 16 }}>
            {testResult.status === 'online' ? (
              <span style={{ color: '#16a34a' }}>
                <CheckCircleOutlined /> 连接成功
              </span>
            ) : (
              <span style={{ color: '#ef4444' }}>
                <CloseCircleOutlined /> 连接失败: {testResult.error || '未知错误'}
              </span>
            )}
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={handleClose}>取消</Button>
          <Button
            type="primary"
            loading={submitting}
            onClick={handleSubmit}
          >
            确定
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
