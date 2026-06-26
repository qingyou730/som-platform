import { useState } from 'react';
import { Table, Tag, Button, Space } from '../../components/ui/shadcn-compat';
import type { TableColumnsType } from '../../components/ui/shadcn-compat';
import { useAlertRules, useDeleteAlertRule } from '../../hooks/useAlertRules';
import { AlertRuleDetail } from './AlertRuleDetail';
import DeleteConfirmModal from '../../components/kubernetes/DeleteConfirmModal';
import type { AlertRule } from '../../types/alertRule';
import { notify as message } from '../../lib/notify';

const severityColors: Record<string, string> = {
  critical: 'red',
  warning: 'orange',
  info: 'blue',
};

const statusColors: Record<string, string> = {
  true: 'green',
  false: 'default',
};

interface AlertRuleListProps {
  env: string;
  onEdit: (rule: AlertRule) => void;
}

export default function AlertRuleList({ env, onEdit }: AlertRuleListProps) {
  const [selectedRule, setSelectedRule] = useState<AlertRule | null>(null);
  const [detailVisible, setDetailVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<AlertRule | null>(null);

  const { data: rules = [], isLoading } = useAlertRules(env);
  const deleteMutation = useDeleteAlertRule();

  const showDetail = (rule: AlertRule) => {
    setSelectedRule(rule);
    setDetailVisible(true);
  };

  const handleDelete = (rule: AlertRule) => {
    setRuleToDelete(rule);
    setDeleteModalVisible(true);
  };

  const confirmDelete = () => {
    if (!ruleToDelete) return;
    deleteMutation.mutate(ruleToDelete.id, {
      onSuccess: () => {
        message.success('告警规则已删除');
        setDeleteModalVisible(false);
        setRuleToDelete(null);
      },
      onError: () => {
        message.error('删除失败');
      },
    });
  };

  const columns: TableColumnsType<AlertRule> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 180,
    },
    {
      title: '严重程度',
      dataIndex: 'severity',
      key: 'severity',
      width: 100,
      render: (severity: AlertRule['severity']) => (
        <Tag color={severityColors[severity]}>{severity}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'enabled',
      key: 'enabled',
      width: 80,
      render: (enabled: boolean) => (
        <Tag color={statusColors[String(enabled)]}>
          {enabled ? '启用' : '禁用'}
        </Tag>
      ),
    },
    {
      title: '告警条件',
      dataIndex: 'expr',
      key: 'expr',
      ellipsis: true,
      width: 300,
      render: (expr: string) => {
        const snippet = expr.length > 50 ? expr.substring(0, 50) + '...' : expr;
        return <span title={expr}>{snippet}</span>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      render: (_: unknown, record: AlertRule) => (
        <Space>
          <Button size="small" onClick={() => onEdit(record)}>
            编辑
          </Button>
          <Button size="small" danger onClick={() => handleDelete(record)}>
            删除
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
      <Table
        columns={columns}
        dataSource={rules}
        loading={isLoading}
        rowKey="id"
        onRow={(record) => ({
          onClick: () => showDetail(record),
          style: { cursor: 'pointer' },
        })}
        pagination={{ pageSize: 10 }}
      />

      <AlertRuleDetail
        rule={selectedRule}
        visible={detailVisible}
        onClose={() => setDetailVisible(false)}
        onEdit={(rule) => {
          setDetailVisible(false);
          onEdit(rule);
        }}
      />

      <DeleteConfirmModal
        open={deleteModalVisible}
        onCancel={() => {
          setDeleteModalVisible(false);
          setRuleToDelete(null);
        }}
        onConfirm={confirmDelete}
        resourceType="告警规则"
        resourceName={ruleToDelete?.name || ''}
        isDeleting={deleteMutation.isPending}
      />
    </>
  );
}
