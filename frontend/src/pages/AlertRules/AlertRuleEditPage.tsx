import { useParams, useNavigate } from 'react-router-dom';
import { Button, Spin } from '../../components/ui/shadcn-compat';
import { ArrowLeftOutlined } from '../../components/ui/icons';
import { useAlertRule } from '../../hooks/useAlertRules';
import AlertRuleForm from './AlertRuleForm';

export default function AlertRuleEditPage() {
  const navigate = useNavigate();
  const params = useParams();
  const id = params.id ? Number(params.id) : undefined;

  const { data: alertRule, isLoading, error } = useAlertRule(id!);

  const handleSuccess = () => {
    navigate('/monitoring/alert-rules');
  };

  const handleCancel = () => {
    navigate('/monitoring/alert-rules');
  };

  if (!id || isNaN(id)) {
    return (
      <div className="page-shell">
        <div className="flow-surface p-6">
          <div className="flex items-center gap-4 mb-6">
            <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
              返回
            </Button>
            <h1 className="text-2xl font-semibold">编辑告警规则</h1>
          </div>
          <div className="text-center text-red-500 py-8">
            <p>无效的告警规则 ID</p>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="page-shell">
        <div className="flow-surface p-6">
          <div className="flex items-center gap-4 mb-6">
            <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
              返回
            </Button>
            <h1 className="text-2xl font-semibold">编辑告警规则</h1>
          </div>
          <div className="flex justify-center py-8">
            <Spin size="large" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !alertRule) {
    return (
      <div className="page-shell">
        <div className="flow-surface p-6">
          <div className="flex items-center gap-4 mb-6">
            <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
              返回
            </Button>
            <h1 className="text-2xl font-semibold">编辑告警规则</h1>
          </div>
          <div className="text-center text-red-500 py-8">
            <p>告警规则不存在或加载失败</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <div className="flow-surface p-6">
        <div className="flex items-center gap-4 mb-6">
          <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
            返回
          </Button>
          <h1 className="text-2xl font-semibold">编辑告警规则</h1>
        </div>

        <AlertRuleForm
          initialValues={alertRule}
          env={alertRule.env}
          onSuccess={handleSuccess}
          onCancel={handleCancel}
        />
      </div>
    </div>
  );
}
