import { useState, useEffect } from 'react';
import { Card, Button, Spin } from '../components/ui/shadcn-compat';
import api from '../api/client';
import type { ApiResponse } from '../types';
import { notify as message } from '../lib/notify';
import { Form, Input, Switch } from '../components/ui/shadcn-compat';

interface WeComConfig {
  webhook_url: string;
  token: string;
  encoding_aes_key: string;
  platform_url: string;
  enabled: boolean;
}

export default function SystemSettingsPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchConfig = async () => {
      setLoading(true);
      try {
        const res = await api.get<ApiResponse<WeComConfig>>('/settings/wecom');
        const config = res.data.data;
        form.setFieldsValue(config);
      } catch {
        message.error('加载企业微信配置失败');
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [form]);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      await api.put('/settings/wecom', values);
      message.success('企业微信配置保存成功');
    } catch (err: any) {
      if (err?.errorFields) {
        // Validation error, form will show field errors
        return;
      }
      message.error('保存企业微信配置失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="企业微信配置" style={{ maxWidth: 600, margin: '0 auto' }}>
      {loading ? (
        <Spin style={{ display: 'block', textAlign: 'center', marginTop: 40 }} />
      ) : (
        <Form form={form} layout="vertical">
          <Form.Item
            label="Webhook URL"
            name="webhook_url"
            rules={[{ required: true, message: '请输入 Webhook URL' }]}
          >
            <Input placeholder="请输入 Webhook URL" />
          </Form.Item>
          <Form.Item
            label="Token"
            name="token"
            rules={[{ required: true, message: '请输入 Token' }]}
          >
            <Input.Password placeholder="请输入 Token" />
          </Form.Item>
          <Form.Item
            label="EncodingAESKey"
            name="encoding_aes_key"
            rules={[{ required: true, message: '请输入 EncodingAESKey' }]}
          >
            <Input.Password placeholder="请输入 EncodingAESKey" />
          </Form.Item>
          <Form.Item
            label="平台 URL"
            name="platform_url"
            rules={[{ required: true, message: '请输入平台 URL' }]}
          >
            <Input placeholder="请输入平台 URL" />
          </Form.Item>
          <Form.Item label="启用" name="enabled" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item>
            <Button type="primary" onClick={handleSave} loading={saving}>
              保存
            </Button>
          </Form.Item>
        </Form>
      )}
    </Card>
  );
}
