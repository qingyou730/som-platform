import { useCreateHost, useUpdateHost } from '../../hooks/useHosts';
import { useCredentials } from '../../hooks/useCredentials';
import type { Host, CreateHostRequest } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, InputNumber, Select } from '../ui/shadcn-compat';

interface Props {
  open: boolean;
  onClose: () => void;
  editingHost?: Host;
}

export function HostModal({ open, onClose, editingHost }: Props) {
  const [form] = Form.useForm();
  const createMutation = useCreateHost();
  const updateMutation = useUpdateHost();
  const { credentials } = useCredentials(1, 100);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: CreateHostRequest = {
        name: values.name,
        hostname: values.hostname,
        port: values.port || 22,
        tags: values.tags || [],
        defaultCredId: values.defaultCredId,
      };

      if (editingHost) {
        await updateMutation.mutateAsync({ id: editingHost.id, data });
        message.success('主机已更新');
      } else {
        await createMutation.mutateAsync(data);
        message.success('主机已创建');
      }
      form.resetFields();
      onClose();
    } catch (err) {
      // Form validation error or API error
    }
  };

  const credentialOptions = credentials.map((c) => ({
    value: c.id,
    label: `${c.name} (${c.username})`,
  }));

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      title={editingHost ? '编辑主机' : '添加主机'}
      okText="确定"
      cancelText="取消"
      confirmLoading={createMutation.isPending || updateMutation.isPending}
      width={520}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          ...editingHost,
          port: editingHost?.port || 22,
        }}
      >
        <Form.Item
          name="name"
          label="名称"
          rules={[
            { required: true, message: '请输入主机名称' },
            { min: 1, max: 64, message: '名称长度需在1-64个字符之间' },
          ]}
        >
          <Input placeholder="例如: 生产服务器-01" />
        </Form.Item>

        <Form.Item
          name="hostname"
          label="IP/主机名"
          rules={[
            { required: true, message: '请输入IP或主机名' },
          ]}
        >
          <Input placeholder="例如: 192.168.1.100 或 server.example.com" />
        </Form.Item>

        <Form.Item
          name="port"
          label="端口"
          rules={[
            { required: true, message: '请输入端口' },
            { type: 'number', min: 1, max: 65535, message: '端口需在1-65535之间' },
          ]}
          initialValue={22}
        >
          <InputNumber min={1} max={65535} style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item
          name="tags"
          label="标签"
        >
          <Select
            mode="tags"
            placeholder="输入标签后按回车添加"
            style={{ width: '100%' }}
            tokenSeparators={[',']}
          />
        </Form.Item>

        <Form.Item
          name="defaultCredId"
          label="默认凭证"
        >
          <Select
            placeholder="选择默认SSH凭证"
            allowClear
            options={credentialOptions}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
