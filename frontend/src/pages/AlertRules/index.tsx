import { useState, useEffect } from 'react';
import { Button, Select, Space, message, Spin } from 'antd';
import { useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { PlusOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { clusterApi, type Cluster } from '../../api/kubernetes';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { useAlertRule } from '../../hooks/useAlertRules';
import AlertRuleList from './AlertRuleList';
import AlertRuleForm from './AlertRuleForm';
import type { AlertRule } from '../../types/alertRule';

export default function AlertRulesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const params = useParams();

  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [isLoadingClusters, setIsLoadingClusters] = useState(true);

  // Determine current mode based on URL
  const isCreateMode = navigate && window.location.pathname.includes('/new');
  const isEditMode = params.id !== undefined;

  // For edit mode, load the existing rule
  const ruleId = params.id ? Number(params.id) : undefined;
  const { data: existingRule, isLoading: isLoadingRule } = useAlertRule(ruleId!);

  // Initialize cluster from URL param or store
  useEffect(() => {
    const urlClusterId = searchParams.get('clusterId');
    if (urlClusterId) {
      setSelectedClusterId(Number(urlClusterId));
    }
  }, [searchParams]);

  // Load clusters list
  useEffect(() => {
    const loadClusters = async () => {
      try {
        const result = await clusterApi.list(1, 100);
        setClusters(result.items);

        // Set default cluster if not already set
        if (!selectedClusterId && result.items.length > 0) {
          const defaultCluster = result.items.find((c) => c.status === 'online') || result.items[0];
          setSelectedClusterId(defaultCluster.id);
        }
      } catch {
        message.error('加载集群列表失败');
      } finally {
        setIsLoadingClusters(false);
      }
    };

    loadClusters();
  }, []);

  const handleCreate = () => {
    if (selectedClusterId) {
      navigate(`/alerts/new?clusterId=${selectedClusterId}`);
    } else {
      navigate('/alerts/new');
    }
  };

  const handleEdit = (rule: AlertRule) => {
    navigate(`/alerts/${rule.id}/edit`);
  };

  const handleSuccess = () => {
    navigate('/monitoring/alert-rules');
  };

  const handleCancel = () => {
    navigate('/monitoring/alert-rules');
  };

  const clusterOptions = clusters.map((c) => ({
    value: c.id,
    label: `${c.name} (${c.status})`,
  }));

  // Create/Edit mode
  if (isCreateMode || isEditMode) {
    return (
      <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
        <div className="bg-white p-6 rounded-lg shadow">
          <div className="flex items-center gap-4 mb-6">
            <Button icon={<ArrowLeftOutlined />} onClick={handleCancel}>
              返回
            </Button>
            <h1 className="text-2xl font-semibold">
              {isCreateMode ? '新建告警规则' : '编辑告警规则'}
            </h1>
          </div>

          {isEditMode && isLoadingRule ? (
            <div className="flex justify-center py-8">
              <Spin size="large" />
            </div>
          ) : (
            <AlertRuleForm
              initialValues={existingRule}
              clusterId={selectedClusterId || existingRule?.clusterId || 0}
              onSuccess={handleSuccess}
              onCancel={handleCancel}
            />
          )}
        </div>
      </div>
    );
  }

  // List mode
  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">告警规则</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          创建告警规则
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-lg shadow mb-4">
        <Space>
          <span className="text-gray-500">集群:</span>
          <Select
            value={selectedClusterId}
            onChange={(value) => {
              setSelectedClusterId(value);
              useKubernetesStore.getState().setSelectedCluster(value);
            }}
            options={clusterOptions}
            loading={isLoadingClusters}
            placeholder="选择集群"
            style={{ width: 200 }}
            allowClear
          />
        </Space>
      </div>

      {/* Alert Rule List */}
      <div className="bg-white p-4 rounded-lg shadow">
        {selectedClusterId ? (
          <AlertRuleList clusterId={selectedClusterId} onEdit={handleEdit} />
        ) : (
          <div className="text-center text-gray-500 py-8">
            <p className="text-lg font-medium">暂无告警规则</p>
            <p className="text-sm">请先选择一个集群</p>
          </div>
        )}
      </div>
    </div>
  );
}
