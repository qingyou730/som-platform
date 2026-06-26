import { Button, Card } from '../components/ui/shadcn-compat';
import { UserOutlined, LockOutlined, MailOutlined } from '../components/ui/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { notify as message } from '../lib/notify';
import { Form, Input } from '../components/ui/shadcn-compat';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register, isLoading, error } = useAuthStore();

  const onFinish = async (values: { email: string; username: string; password: string }) => {
    try {
      await register(values.email, values.username, values.password);
      message.success('注册成功，请登录');
      navigate('/login');
    } catch {
      // Error is set in store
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
          <h1 className="auth-heading">让团队从同一个入口开始协作。</h1>
          <p className="auth-description">
            注册后账号会进入审批流程，通过后即可访问平台功能和对应权限范围内的运维资源。
          </p>
          <div className="auth-feature-grid">
            <div className="auth-feature">
              <strong>本地认证</strong>
              <span>快速上线，预留企业认证扩展</span>
            </div>
            <div className="auth-feature">
              <strong>角色权限</strong>
              <span>按角色控制用户和操作范围</span>
            </div>
            <div className="auth-feature">
              <strong>审批留痕</strong>
              <span>注册与操作记录可追踪</span>
            </div>
          </div>
        </div>
      </section>
      <main className="auth-form-wrap">
        <Card className="auth-card">
        <h2 className="auth-form-title">注册账号</h2>
        <p className="auth-form-subtitle">创建账号后等待管理员审批。</p>
        {error && <div className="auth-error">{error}</div>}
        <Form onFinish={onFinish} size="large">
          <Form.Item name="email" rules={[
            { required: true, message: '请输入邮箱' },
            { type: 'email', message: '请输入有效邮箱' }
          ]}>
            <Input prefix={<MailOutlined />} placeholder="邮箱" />
          </Form.Item>
          <Form.Item name="username" rules={[
            { required: true, message: '请输入用户名' },
            { min: 3, message: '用户名至少3个字符' }
          ]}>
            <Input prefix={<UserOutlined />} placeholder="用户名" />
          </Form.Item>
          <Form.Item name="password" rules={[
            { required: true, message: '请输入密码' },
            { min: 6, message: '密码至少6个字符' }
          ]}>
            <Input.Password prefix={<LockOutlined />} placeholder="密码" />
          </Form.Item>
          <Form.Item name="confirmPassword" dependencies={['password']} rules={[
            { required: true, message: '请确认密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('password') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error('两次密码不一致'));
              },
            }),
          ]}>
            <Input.Password prefix={<LockOutlined />} placeholder="确认密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={isLoading} block>
              注册
            </Button>
          </Form.Item>
          <div className="text-center text-sm">
            已有账号？<Link to="/login">立即登录</Link>
          </div>
        </Form>
      </Card>
      </main>
    </div>
  );
}
