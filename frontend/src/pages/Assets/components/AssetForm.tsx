import { Modal, Form, Input, Select, InputNumber } from 'antd';
import type { Server, Service } from '../services/assetApi';

interface ServerFormProps {
  open: boolean;
  server?: Server | null;
  onSubmit: (data: Partial<Server>) => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ServerForm({ open, server, onSubmit, onCancel, loading }: ServerFormProps) {
  const [form] = Form.useForm();

  const handleOk = () => {
    form.validateFields().then((values) => {
      onSubmit(values);
      form.resetFields();
    });
  };

  return (
    <Modal
      title={server ? '编辑服务器' : '新增服务器'}
      open={open}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onCancel();
      }}
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical" initialValues={server || {}}>
        <Form.Item name="hostname" label="主机名" rules={[{ required: true }]}>
          <Input placeholder="请输入主机名" />
        </Form.Item>
        <Form.Item name="ip" label="IP" rules={[{ required: true }]}>
          <Input placeholder="请输入IP地址" />
        </Form.Item>
        <Form.Item name="status" label="状态" rules={[{ required: true }]}>
          <Select>
            <Select.Option value="online">在线</Select.Option>
            <Select.Option value="offline">离线</Select.Option>
            <Select.Option value="maintenance">维护中</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item name="idc" label="机房">
          <Input placeholder="请输入机房" />
        </Form.Item>
        <Form.Item name="cpuCores" label="CPU核心数">
          <InputNumber min={1} max={256} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="memoryGb" label="内存(GB)">
          <InputNumber min={1} max={1024} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="diskGb" label="磁盘(GB)">
          <InputNumber min={1} max={10240} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="os" label="操作系统">
          <Input placeholder="如: Ubuntu 22.04" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

interface ServiceFormProps {
  open: boolean;
  service?: Service | null;
  servers?: Server[];
  onSubmit: (data: Partial<Service>) => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ServiceForm({ open, service, servers = [], onSubmit, onCancel, loading }: ServiceFormProps) {
  const [form] = Form.useForm();

  const handleOk = () => {
    form.validateFields().then((values) => {
      onSubmit(values);
      form.resetFields();
    });
  };

  return (
    <Modal
      title={service ? '编辑服务' : '新增服务'}
      open={open}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onCancel();
      }}
      confirmLoading={loading}
    >
      <Form form={form} layout="vertical" initialValues={service || {}}>
        <Form.Item name="name" label="名称" rules={[{ required: true }]}>
          <Input placeholder="请输入服务名称" />
        </Form.Item>
        <Form.Item name="type" label="类型" rules={[{ required: true }]}>
          <Select>
            <Select.Option value="web">Web</Select.Option>
            <Select.Option value="database">数据库</Select.Option>
            <Select.Option value="cache">缓存</Select.Option>
            <Select.Option value="queue">队列</Select.Option>
            <Select.Option value="storage">存储</Select.Option>
            <Select.Option value="other">其他</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item name="port" label="端口">
          <InputNumber min={1} max={65535} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="status" label="状态" rules={[{ required: true }]}>
          <Select>
            <Select.Option value="running">运行中</Select.Option>
            <Select.Option value="stopped">已停止</Select.Option>
            <Select.Option value="warning">告警</Select.Option>
            <Select.Option value="unknown">未知</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item name="serverId" label="所属服务器">
          <Select allowClear placeholder="请选择服务器">
            {servers.map((s) => (
              <Select.Option key={s.id} value={s.id}>{s.hostname}</Select.Option>
            ))}
          </Select>
        </Form.Item>
        <Form.Item name="version" label="版本">
          <Input placeholder="如: 1.0.0" />
        </Form.Item>
      </Form>
    </Modal>
  );
}