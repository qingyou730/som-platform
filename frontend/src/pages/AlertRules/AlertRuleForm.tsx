import { useState, useEffect, useCallback } from 'react';
import { Button, Space, Alert, Divider } from '../../components/ui/shadcn-compat';
import { useCreateAlertRule, useUpdateAlertRule, useValidatePromQL } from '../../hooks/useAlertRules';
import type { AlertRule, CreateAlertRuleRequest } from '../../types/alertRule';
import { notify as message } from '../../lib/notify';
import { Form, Input, Select } from '../../components/ui/shadcn-compat';

const SEVERITY_OPTIONS = [
  { value: 'critical', label: '严重 (critical)' },
  { value: 'warning', label: '警告 (warning)' },
  { value: 'info', label: '信息 (info)' },
];

const FOR_DURATION_OPTIONS = [
  { value: '0', label: '立即 (0)' },
  { value: '1m', label: '1 分钟' },
  { value: '5m', label: '5 分钟' },
  { value: '10m', label: '10 分钟' },
  { value: '30m', label: '30 分钟' },
  { value: '1h', label: '1 小时' },
];

interface AlertRuleFormProps {
  initialValues?: AlertRule;
  env: string;
  onSuccess: () => void;
  onCancel: () => void;
}

type ValidationStatus = 'idle' | 'validating' | 'valid' | 'invalid' | 'unreachable';

export default function AlertRuleForm({
  initialValues,
  env,
  onSuccess,
  onCancel,
}: AlertRuleFormProps) {
  const [form] = Form.useForm<CreateAlertRuleRequest>();
  const [validationStatus, setValidationStatus] = useState<ValidationStatus>('idle');
  const [validationError, setValidationError] = useState<string>('');
  const [debounceTimer, setDebounceTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const [hasUserAcknowledgedWarning, setHasUserAcknowledgedWarning] = useState(false);

  const createMutation = useCreateAlertRule();
  const updateMutation = useUpdateAlertRule();
  const validateMutation = useValidatePromQL();

  const isEditing = !!initialValues;
  const isPending = createMutation.isPending || updateMutation.isPending;

  const validatePromQL = useCallback(
    (expr: string) => {
      if (!expr.trim()) {
        setValidationStatus('idle');
        setValidationError('');
        return;
      }

      setValidationStatus('validating');
      validateMutation.mutate(
        { query: expr, env },
        {
          onSuccess: (result) => {
            if (result.valid) {
              setValidationStatus('valid');
              setValidationError('');
            } else {
              setValidationStatus('invalid');
              setValidationError(result.error || 'PromQL 表达式语法错误');
            }
            setHasUserAcknowledgedWarning(false);
          },
          onError: () => {
            // Prometheus unreachable or other error
            setValidationStatus('unreachable');
            setValidationError('Prometheus 暂时不可达，规则将保存但可能无法立即生效');
          },
        }
      );
    },
    [validateMutation, env]
  );

  // Debounced validation on expr change
  const handleExprChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const expr = e.target.value;
    form.setFieldValue('expr', expr);

    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }

    const timer = setTimeout(() => {
      validatePromQL(expr);
    }, 500);

    setDebounceTimer(timer);
  };

  // Manual validation trigger
  const handleManualValidate = () => {
    const expr = form.getFieldValue('expr');
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      setDebounceTimer(null);
    }
    validatePromQL(expr);
  };

  const canSubmit =
    (validationStatus === 'valid') ||
    (validationStatus === 'unreachable' && hasUserAcknowledgedWarning);

  const handleSubmit = (values: CreateAlertRuleRequest) => {
    if (validationStatus === 'invalid') {
      message.error('请先修复 PromQL 表达式错误');
      return;
    }

    const payload = {
      ...values,
      enabled: values.enabled ?? true,
      env,
    };

    if (isEditing && initialValues) {
      updateMutation.mutate(
        { id: initialValues.id, data: payload },
        {
          onSuccess: () => {
            message.success('告警规则已更新');
            onSuccess();
          },
          onError: () => {
            message.error('更新失败');
          },
        }
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: () => {
          message.success('告警规则已创建');
          onSuccess();
        },
        onError: () => {
          message.error('创建失败');
        },
      });
    }
  };

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
    };
  }, [debounceTimer]);

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={
        initialValues
          ? {
              name: initialValues.name,
              severity: initialValues.severity,
              expr: initialValues.expr,
              forDuration: initialValues.forDuration || '0',
              description: initialValues.description,
              labels: initialValues.labels,
              annotations: initialValues.annotations,
              enabled: initialValues.enabled,
              env: initialValues.env,
            }
          : {
              severity: 'warning',
              forDuration: '0',
              enabled: true,
              labels: {},
              annotations: {},
              env,
            }
      }
      onFinish={handleSubmit}
    >
      <Form.Item
        name="name"
        label="名称"
        rules={[{ required: true, message: '请输入告警规则名称' }]}
      >
        <Input placeholder="请输入告警规则名称" />
      </Form.Item>

      <Form.Item
        name="severity"
        label="严重程度"
        rules={[{ required: true, message: '请选择严重程度' }]}
      >
        <Select options={SEVERITY_OPTIONS} placeholder="请选择严重程度" />
      </Form.Item>

      <Form.Item label="标签" name="labels">
        <Input placeholder="格式: key=value, 回车确认" />
      </Form.Item>

      <Form.Item
        name="expr"
        label="PromQL 表达式"
        rules={[{ required: true, message: '请输入 PromQL 表达式' }]}
      >
        <Input.TextArea
          rows={4}
          placeholder="例如: sum(rate(http_requests_total[5m])) > 100"
          onChange={handleExprChange}
        />
      </Form.Item>

      {/* Validation status display */}
      {validationStatus !== 'idle' && (
        <div className="mb-4">
          {validationStatus === 'validating' && (
            <Alert title="正在验证 PromQL 表达式..." type="info" showIcon />
          )}
          {validationStatus === 'valid' && (
            <Alert title="PromQL 表达式验证通过" type="success" showIcon />
          )}
          {validationStatus === 'invalid' && (
            <Alert title={`PromQL 表达式语法错误: ${validationError}`} type="error" showIcon />
          )}
          {validationStatus === 'unreachable' && (
            <>
              <Alert
                title="Prometheus 暂时不可达"
                description="规则将保存但可能无法立即生效"
                type="warning"
                showIcon
              />
              {!hasUserAcknowledgedWarning && (
                <Button
                  type="link"
                  size="small"
                  onClick={() => setHasUserAcknowledgedWarning(true)}
                  className="mt-2"
                >
                  仍要保存
                </Button>
              )}
            </>
          )}
        </div>
      )}

      <Form.Item
        name="forDuration"
        label="持续时间 (for)"
        rules={[{ required: true, message: '请选择持续时间' }]}
      >
        <Select options={FOR_DURATION_OPTIONS} placeholder="请选择持续时间" />
      </Form.Item>

      <Form.Item name="description" label="描述">
        <Input.TextArea rows={3} placeholder="请输入告警描述" />
      </Form.Item>

      <Divider />

      <Form.Item className="mb-0">
        <Space>
          <Button onClick={handleManualValidate} disabled={validationStatus === 'validating'}>
            验证 PromQL
          </Button>
          <Button
            type="primary"
            htmlType="submit"
            disabled={!canSubmit}
            loading={isPending}
          >
            {isPending ? '保存中...' : '保存'}
          </Button>
          <Button onClick={onCancel} disabled={isPending}>
            取消
          </Button>
        </Space>
      </Form.Item>
    </Form>
  );
}
