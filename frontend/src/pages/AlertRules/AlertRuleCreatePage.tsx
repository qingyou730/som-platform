import { useSearchParams } from 'react-router-dom';
import { Button } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import AlertRuleForm from './AlertRuleForm';

export default function AlertRuleCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const env = searchParams.get('env') || 'production';

  const handleSuccess = () => {
    navigate('/monitoring/alert-rules');
  };

  const handleCancel = () => {
    navigate('/monitoring/alert-rules');
  };

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="flex items-center gap-4 mb-6">
          <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
            返回
          </Button>
          <h1 className="text-2xl font-semibold">新建告警规则</h1>
        </div>

        <AlertRuleForm
          env={env}
          onSuccess={handleSuccess}
          onCancel={handleCancel}
        />
      </div>
    </div>
  );
}
