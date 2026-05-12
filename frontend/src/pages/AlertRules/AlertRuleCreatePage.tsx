import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, message } from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import AlertRuleForm from './AlertRuleForm';

export default function AlertRuleCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const clusterId = searchParams.get('clusterId')
    ? Number(searchParams.get('clusterId'))
    : null;

  useEffect(() => {
    if (clusterId === null) {
      message.error('缺少 clusterId 参数，请先选择集群');
    }
  }, [clusterId]);

  const handleSuccess = () => {
    navigate('/monitoring/alerts');
  };

  const handleCancel = () => {
    navigate('/monitoring/alerts');
  };

  if (clusterId === null) {
    return (
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-4 mb-6">
            <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
              返回
            </Button>
            <h1 className="text-2xl font-semibold">新建告警规则</h1>
          </div>
          <div className="text-center text-red-500 py-8">
            <p>缺少 clusterId 参数，请先从告警规则列表页面进入创建页面</p>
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
          <h1 className="text-2xl font-semibold">新建告警规则</h1>
        </div>

        <AlertRuleForm
          clusterId={clusterId}
          onSuccess={handleSuccess}
          onCancel={handleCancel}
        />
      </div>
    </div>
  );
}
