import { useCreateScript, useUpdateScript } from '../../hooks/useScripts';
import type { Script, CreateScriptRequest } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, Select } from '../ui/shadcn-compat';

const INTERPRETER_OPTIONS = [
  { value: 'bash', label: 'Bash (bash)' },
  { value: 'sh', label: 'Shell (sh)' },
  { value: 'python3', label: 'Python 3 (python3)' },
];

interface Props {
  open: boolean;
  onClose: () => void;
  editingScript?: Script;
}

export function ScriptModal({ open, onClose, editingScript }: Props) {
  const [form] = Form.useForm();
  const createMutation = useCreateScript();
  const updateMutation = useUpdateScript();

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: CreateScriptRequest = {
        name: values.name,
        description: values.description,
        interpreter: values.interpreter,
        content: values.content,
      };

      if (editingScript) {
        await updateMutation.mutateAsync({ id: editingScript.id, data });
        message.success('脚本已更新');
      } else {
        await createMutation.mutateAsync(data);
        message.success('脚本已创建');
      }
      form.resetFields();
      onClose();
    } catch (err) {
      // Form validation error or API error
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      title={editingScript ? '编辑脚本' : '上传脚本'}
      okText="确定"
      cancelText="取消"
      confirmLoading={createMutation.isPending || updateMutation.isPending}
      width={640}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={editingScript}
      >
        <Form.Item
          name="name"
          label="名称"
          rules={[
            { required: true, message: '请输入脚本名称' },
            { min: 1, max: 64, message: '名称长度需在1-64个字符之间' },
          ]}
        >
          <Input placeholder="例如: 系统健康检查脚本" />
        </Form.Item>

        <Form.Item
          name="description"
          label="用途描述"
          rules={[
            { max: 256, message: '描述不能超过256个字符' },
          ]}
        >
          <Input.TextArea
            placeholder="描述脚本的用途和使用场景（可选）"
            rows={2}
          />
        </Form.Item>

        <Form.Item
          name="interpreter"
          label="解释器"
          rules={[
            { required: true, message: '请选择解释器' },
          ]}
        >
          <Select
            placeholder="选择脚本解释器"
            options={INTERPRETER_OPTIONS}
          />
        </Form.Item>

        <Form.Item
          name="content"
          label="脚本内容"
          rules={[
            { required: true, message: '请输入脚本内容' },
          ]}
        >
          <Input.TextArea
            placeholder="#!/bin/bash
echo 'Hello, World!'"
            className="font-mono"
            rows={12}
            style={{ resize: 'vertical' }}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
