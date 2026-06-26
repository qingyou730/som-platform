import { Button, Card } from '../components/ui/shadcn-compat';
import { MailOutlined } from '../components/ui/icons';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import api from '../api/client';
import type { ApiResponse } from '../types';
import { notify as message } from '../lib/notify';
import { Form, Input } from '../components/ui/shadcn-compat';

export default function ResetPasswordPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const onFinish = async (values: { email: string }) => {
    setIsLoading(true);
    try {
      await api.post<ApiResponse<null>>('/auth/reset-password', { email: values.email });
      setSent(true);
      message.success('重置链接已发送到您的邮箱（v1: 请查看服务端日志）');
    } catch {
      message.error('发送失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="auth-info">
        <div className="auth-info-inner">
          <div className="auth-logo-row">
            <div>
              <div className="auth-product-name">SOM-Platform</div>
              <div className="auth-product-subtitle">智能运维管理平台</div>
            </div>
          </div>
          <h1 className="auth-heading">恢复访问，继续处理运维事项。</h1>
          <p className="auth-description">
            输入注册邮箱后，系统会生成密码重置流程。当前版本会把重置链接输出到服务端日志。
          </p>
        </div>
      </section>
      <main className="auth-form-wrap">
      <Card className="auth-card">
        <h2 className="auth-form-title">重置密码</h2>
        <p className="auth-form-subtitle">填写邮箱以获取密码重置链接。</p>
        {sent ? (
          <div className="text-center">
            <p className="mb-4 text-gray-600">重置链接已发送到您的邮箱，请查收。</p>
            <Link to="/login">返回登录</Link>
          </div>
        ) : (
          <Form onFinish={onFinish} size="large">
            <Form.Item name="email" rules={[
              { required: true, message: '请输入邮箱' },
              { type: 'email', message: '请输入有效邮箱' }
            ]}>
              <Input prefix={<MailOutlined />} placeholder="邮箱" />
            </Form.Item>
            <Form.Item>
              <Button type="primary" htmlType="submit" loading={isLoading} block>
                发送重置链接
              </Button>
            </Form.Item>
            <div className="text-center text-sm">
              <Link to="/login">返回登录</Link>
            </div>
          </Form>
        )}
      </Card>
      </main>
    </div>
  );
}
