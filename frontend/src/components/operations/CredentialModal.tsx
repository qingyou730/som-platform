import { useCreateCredential, useUpdateCredential } from '../../hooks/useCredentials';
import type { Credential, CreateCredentialRequest } from '../../api/operations';
import { useState, useEffect } from 'react';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, Radio } from '../ui/shadcn-compat';

interface Props {
  open: boolean;
  onClose: () => void;
  editingCredential?: Credential;
}

export function CredentialModal({ open, onClose, editingCredential }: Props) {
  const [form] = Form.useForm();
  const createMutation = useCreateCredential();
  const updateMutation = useUpdateCredential();
  const [credentialType, setCredentialType] = useState<'password' | 'private_key'>('password');

  // Reset form and type when modal opens/closes or editingCredential changes
  useEffect(() => {
    if (open) {
      if (editingCredential) {
        setCredentialType(editingCredential.type);
      } else {
        setCredentialType('password');
        form.resetFields();
      }
    }
  }, [open, editingCredential, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: CreateCredentialRequest = {
        name: values.name,
        type: values.type,
        username: values.username,
      };

      if (values.type === 'password') {
        data.password = values.password;
      } else {
        data.privateKey = values.privateKey;
      }

      if (editingCredential) {
        await updateMutation.mutateAsync({ id: editingCredential.id, data });
        message.success('凭证已更新');
      } else {
        await createMutation.mutateAsync(data);
        message.success('凭证已创建');
      }
      form.resetFields();
      onClose();
    } catch (err) {
      // Form validation error or API error
    }
  };

  const handleTypeChange = (type: 'password' | 'private_key') => {
    setCredentialType(type);
    form.setFieldsValue({ type });
    if (type === 'password') {
      form.setFieldsValue({ privateKey: undefined });
    } else {
      form.setFieldsValue({ password: undefined });
    }
  };

  // File upload handler for private key
  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      form.setFieldsValue({ privateKey: content });
      // Also switch to private_key type if not already
      if (credentialType !== 'private_key') {
        handleTypeChange('private_key');
      }
    };
    reader.readAsText(file);
    return false; // Prevent default upload behavior
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      title={editingCredential ? '编辑凭证' : '添加凭证'}
      okText="确定"
      cancelText="取消"
      confirmLoading={createMutation.isPending || updateMutation.isPending}
      width={520}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={editingCredential}
      >
        <Form.Item
          name="type"
          label="凭证类型"
          rules={[{ required: true, message: '请选择凭证类型' }]}
        >
          <Radio.Group onChange={(e) => handleTypeChange(e.target.value)}>
            <Radio value="password">密码</Radio>
            <Radio value="private_key">私钥</Radio>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          name="name"
          label="名称"
          rules={[
            { required: true, message: '请输入凭证名称' },
            { min: 1, max: 64, message: '名称长度需在1-64个字符之间' },
          ]}
        >
          <Input placeholder="例如: 生产服务器SSH密钥" />
        </Form.Item>

        <Form.Item
          name="username"
          label="用户名"
          rules={[
            { required: true, message: '请输入用户名' },
            { min: 1, max: 100, message: '用户名长度需在1-100个字符之间' },
          ]}
        >
          <Input placeholder="例如: root" />
        </Form.Item>

        {/* Password type fields */}
        {credentialType !== 'private_key' && (
          <Form.Item
            name="password"
            label="密码"
            rules={[{ required: true, message: '请输入密码' }]}
          >
            <Input.Password placeholder="请输入SSH密码" />
          </Form.Item>
        )}

        {/* Private key type fields */}
        {credentialType === 'private_key' && (
          <>
            <Form.Item
              name="privateKey"
              label="私钥内容"
              rules={[{ required: true, message: '请输入私钥内容或上传文件' }]}
            >
              <Input.TextArea
                placeholder="-----BEGIN RSA PRIVATE KEY-----
...
-----END RSA PRIVATE KEY-----"
                className="font-mono"
                rows={8}
                style={{ resize: 'vertical' }}
              />
            </Form.Item>

            <Form.Item label="或上传私钥文件">
              <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">
                选择文件
                <input
                  type="file"
                  accept=".pem,.key,.ppk"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      handleFileUpload(file);
                    }
                    event.target.value = '';
                  }}
                />
              </label>
              <span style={{ marginLeft: 8, color: '#9ca3af' }}>
                支持 .pem, .key, .ppk 格式
              </span>
            </Form.Item>
          </>
        )}
      </Form>
    </Modal>
  );
}
