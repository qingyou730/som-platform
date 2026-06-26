import { Button, Card } from '../components/ui/shadcn-compat';
import { UserOutlined, LockOutlined } from '../components/ui/icons';
import { useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { notify as message } from '../lib/notify';
import { Form, Input } from '../components/ui/shadcn-compat';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isLoading, error } = useAuthStore();

  const onFinish = async (values: { email: string; password: string }) => {
    try {
      await login(values.email, values.password);
      message.success('登录成功');
      navigate('/');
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
          <h1 className="auth-heading">统一入口，稳定推进每一次运维操作。</h1>
          <p className="auth-description">
            面向中型研发与运维团队，把监控、Kubernetes、脚本执行和审批流程聚合到一个清晰的控制台。
          </p>
          <div className="auth-feature-grid">
            <div className="auth-feature">
              <strong>可观测</strong>
              <span>Prometheus 指标与告警集中查看</span>
            </div>
            <div className="auth-feature">
              <strong>可执行</strong>
              <span>脚本、主机与工作流统一触发</span>
            </div>
            <div className="auth-feature">
              <strong>可审计</strong>
              <span>审批、日志和操作记录可追踪</span>
            </div>
          </div>
        </div>
      </section>
      <main className="auth-form-wrap">
        <Card className="auth-card">
        <h2 className="auth-form-title">登录控制台</h2>
        <p className="auth-form-subtitle">使用平台账号进入 SOM 运维管理控制台。</p>
        {error && <div className="auth-error">{error}</div>}
        <Form onFinish={onFinish} size="large">
          <Form.Item name="email" rules={[
            { required: true, message: '请输入邮箱' },
            { type: 'email', message: '请输入有效邮箱' }
          ]}>
            <Input prefix={<UserOutlined />} placeholder="邮箱" />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={isLoading} block>
              登录
            </Button>
          </Form.Item>
          <div className="flex justify-between text-sm">
            <Link to="/register">注册账号</Link>
            <Link to="/reset-password">忘记密码</Link>
          </div>
        </Form>
      </Card>
      </main>
    </div>
  );
}
