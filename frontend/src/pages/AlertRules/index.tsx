import { useState, useEffect } from 'react';
import { Button, Space, Spin } from '../../components/ui/shadcn-compat';
import { useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { PlusOutlined, ArrowLeftOutlined } from '../../components/ui/icons';
import { prometheusConfigApi, type PrometheusConfig } from '../../api/prometheusConfig';
import { useAlertRule } from '../../hooks/useAlertRules';
import AlertRuleList from './AlertRuleList';
import AlertRuleForm from './AlertRuleForm';
import type { AlertRule } from '../../types/alertRule';
import { notify as message } from '../../lib/notify';
import { Select } from '../../components/ui/shadcn-compat';

export default function AlertRulesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const params = useParams();

  const [configs, setConfigs] = useState<PrometheusConfig[]>([]);
  const [selectedEnv, setSelectedEnv] = useState<string | null>(null);
  const [isLoadingConfigs, setIsLoadingConfigs] = useState(true);

  // Determine current mode based on URL
  const isCreateMode = window.location.pathname.includes('/new');
  const isEditMode = params.id !== undefined;

  // For edit mode, load the existing rule
  const ruleId = params.id ? Number(params.id) : undefined;
  const { data: existingRule, isLoading: isLoadingRule } = useAlertRule(ruleId!);

  // Initialize env from URL param
  useEffect(() => {
    const urlEnv = searchParams.get('env');
    if (urlEnv) {
      setSelectedEnv(urlEnv);
    }
  }, [searchParams]);

  // Load Prometheus configs list
  useEffect(() => {
    const loadConfigs = async () => {
      try {
        const result = await prometheusConfigApi.list();
        setConfigs(result);

        // Set default env if not already set
        if (!selectedEnv && result.length > 0) {
          const defaultConfig = result.find((c) => c.isDefault) || result[0];
          setSelectedEnv(defaultConfig.environment);
        }
      } catch {
        message.error('加载 Prometheus 配置列表失败');
      } finally {
        setIsLoadingConfigs(false);
      }
    };

    loadConfigs();
  }, []);

  const handleCreate = () => {
    if (selectedEnv) {
      navigate(`/alerts/new?env=${selectedEnv}`);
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

  const envOptions = configs.map((c) => ({
    value: c.environment,
    label: `${c.name} (${c.environment})`,
  }));

  // Create/Edit mode
  if (isCreateMode || isEditMode) {
    return (
      <div className="page-shell">
        <div className="flow-surface p-6">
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
              env={selectedEnv || existingRule?.env || 'production'}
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
    <div className="page-shell">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">告警规则</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
          创建告警规则
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flow-surface p-4 mb-4">
        <Space>
          <span className="text-gray-500">环境:</span>
          <Select
            value={selectedEnv}
            onChange={(value) => {
              setSelectedEnv(value);
            }}
            options={envOptions}
            loading={isLoadingConfigs}
            placeholder="选择环境"
            style={{ width: 200 }}
            allowClear
          />
        </Space>
      </div>

      {/* Alert Rule List */}
      <div className="flow-surface p-4">
        {selectedEnv ? (
          <AlertRuleList env={selectedEnv} onEdit={handleEdit} />
        ) : (
          <div className="text-center text-gray-500 py-8">
            <p className="text-lg font-medium">暂无告警规则</p>
            <p className="text-sm">请先选择一个环境</p>
          </div>
        )}
      </div>
    </div>
  );
}
