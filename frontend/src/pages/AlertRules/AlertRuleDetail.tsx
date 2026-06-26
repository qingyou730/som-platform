import { Tag, Button, Space } from '../../components/ui/shadcn-compat';
import type { AlertRule } from '../../types/alertRule';
import { Descriptions, Drawer } from '../../components/ui/shadcn-compat';

const severityColors: Record<string, string> = {
  critical: 'red',
  warning: 'orange',
  info: 'blue',
};

interface AlertRuleDetailProps {
  rule: AlertRule | null;
  visible: boolean;
  onClose: () => void;
  onEdit: (rule: AlertRule) => void;
}

export function AlertRuleDetail({ rule, visible, onClose, onEdit }: AlertRuleDetailProps) {
  if (!rule) return null;

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      // Silent success - clipboard API doesn't always work in all contexts
    });
  };

  return (
    <Drawer
      title="告警规则详情"
      styles={{ wrapper: { width: 400 } }}
      open={visible}
      onClose={onClose}
      footer={
        <Space>
          <Button type="primary" onClick={() => onEdit(rule)}>
            编辑
          </Button>
          <Button onClick={onClose}>关闭</Button>
        </Space>
      }
    >
      <Descriptions column={1} bordered size="small">
        <Descriptions.Item label="名称">{rule.name}</Descriptions.Item>
        <Descriptions.Item label="环境">{rule.env}</Descriptions.Item>
        <Descriptions.Item label="严重程度">
          <Tag color={severityColors[rule.severity]}>{rule.severity}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="状态">
          <Tag color={rule.enabled ? 'green' : 'default'}>
            {rule.enabled ? '启用' : '禁用'}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label="PromQL 表达式">
          <div className="flex items-center gap-2">
            <span className="flex-1 break-all">{rule.expr}</span>
            <Button size="small" onClick={() => handleCopy(rule.expr)}>
              复制
            </Button>
          </div>
        </Descriptions.Item>
        <Descriptions.Item label="持续时间">
          {rule.forDuration || '立即触发'}
        </Descriptions.Item>
        <Descriptions.Item label="标签">
          <div className="flex flex-wrap gap-1">
            {Object.entries(rule.labels || {}).map(([k, v]) => (
              <Tag key={k}>{k}: {v}</Tag>
            ))}
          </div>
        </Descriptions.Item>
        {rule.description && (
          <Descriptions.Item label="描述">{rule.description}</Descriptions.Item>
        )}
        <Descriptions.Item label="创建时间">
          {new Date(rule.createdAt).toLocaleString()}
        </Descriptions.Item>
        <Descriptions.Item label="更新时间">
          {new Date(rule.updatedAt).toLocaleString()}
        </Descriptions.Item>
      </Descriptions>
    </Drawer>
  );
}
