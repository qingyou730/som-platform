import { Form, Input, Button, Card, Typography, message } from 'antd';
import { MailOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import api from '../api/client';
import type { ApiResponse } from '../types';

const { Title } = Typography;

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
    <div className="min-h-screen flex items-center justify-center bg-gray-100">
      <Card className="w-full max-w-md shadow-lg">
        <Title level={3} className="text-center mb-8">重置密码</Title>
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
    </div>
  );
}
