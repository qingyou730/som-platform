import { useParams, useNavigate } from 'react-router-dom';
import { Button, Spin, message } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useAlertRule } from '../../hooks/useAlertRules';
import AlertRuleForm from './AlertRuleForm';

export default function AlertRuleEditPage() {
  const navigate = useNavigate();
  const params = useParams();
  const id = params.id ? Number(params.id) : undefined;

  const { data: alertRule, isLoading, error } = useAlertRule(id!);

  const handleSuccess = () => {
    navigate('/monitoring/alerts');
  };

  const handleCancel = () => {
    navigate('/monitoring/alerts');
  };

  if (!id || isNaN(id)) {
    return (
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
        <div className="bg-white p-6 rounded-lg shadow">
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
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
        <div className="bg-white p-6 rounded-lg shadow">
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
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
        <div className="bg-white p-6 rounded-lg shadow">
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
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="flex items-center gap-4 mb-6">
          <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
            返回
          </Button>
          <h1 className="text-2xl font-semibold">编辑告警规则</h1>
        </div>

        <AlertRuleForm
          initialValues={alertRule}
          clusterId={alertRule.clusterId}
          onSuccess={handleSuccess}
          onCancel={handleCancel}
        />
      </div>
    </div>
  );
}
