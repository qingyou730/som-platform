import { useState } from 'react';
import { Space } from '../../components/ui/shadcn-compat';
import { AlertList } from './components/AlertList';
import { Select } from '../../components/ui/shadcn-compat';

const STATUS_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'firing', label: '活跃' },
  { value: 'acknowledged', label: '已确认' },
  { value: 'resolved', label: '已处理' },
];

const SEVERITY_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'critical', label: '严重' },
  { value: 'warning', label: '警告' },
  { value: 'info', label: '信息' },
];

export default function AlertListPage() {
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">告警管理</h1>
      </div>

      {/* Filters */}
      <div className="flow-surface p-4 mb-4">
        <Space size="large">
          <div className="flex items-center">
            <span className="text-gray-500 mr-2">状态:</span>
            <Select
              value={statusFilter}
              onChange={setStatusFilter}
              options={STATUS_OPTIONS}
              style={{ width: 120 }}
            />
          </div>
          <div className="flex items-center">
            <span className="text-gray-500 mr-2">严重程度:</span>
            <Select
              value={severityFilter}
              onChange={setSeverityFilter}
              options={SEVERITY_OPTIONS}
              style={{ width: 120 }}
            />
          </div>
        </Space>
      </div>

      {/* Alert List */}
      <div className="flow-surface p-4">
        <AlertList />
      </div>
    </div>
  );
}
