import { useState } from 'react';
import { Table, Button, Tag, DatePicker, Select, Space } from 'antd';
import type { TableColumnsType } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import { PlusOutlined, EyeOutlined, FilterOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExecutionSubmitModal } from '../../components/operations/ExecutionSubmitModal';
import { useExecutions } from '../../hooks/useExecutions';
import type { Execution, ExecutionFilters } from '../../api/operations';
import { scriptApi, hostApi } from '../../api/operations';

const STATUS_CONFIG: Record<string, { color: string; label: string }> = {
  pending: { color: 'default', label: '等待中' },
  running: { color: 'processing', label: '执行中' },
  success: { color: 'success', label: '成功' },
  failed: { color: 'error', label: '失败' },
  partial: { color: 'warning', label: '部分成功' },
  cancelled: { color: 'default', label: '已取消' },
};

const STATUS_OPTIONS = [
  { value: 'pending', label: '等待中' },
  { value: 'running', label: '执行中' },
  { value: 'success', label: '成功' },
  { value: 'failed', label: '失败' },
  { value: 'partial', label: '部分成功' },
  { value: 'cancelled', label: '已取消' },
];

const rangePresets: Record<string, [Dayjs, Dayjs] | null> = {
  '全部': null,
  '今天': [dayjs().startOf('day'), dayjs().endOf('day')],
  '最近7天': [dayjs().subtract(7, 'day'), dayjs()],
  '最近30天': [dayjs().subtract(30, 'day'), dayjs()],
};

export default function ExecutionsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [modalOpen, setModalOpen] = useState(false);
  const [timeRangeKey, setTimeRangeKey] = useState<string>('全部');
  const [filters, setFilters] = useState<ExecutionFilters>({
    rangeStart: '',
    rangeEnd: '',
    statuses: [],
    scriptIds: [],
    hostIds: [],
  });
  const navigate = useNavigate();

  const { executions, total, isLoading } = useExecutions(page, pageSize, filters);

  // Fetch scripts and hosts for filter dropdowns
  const { data: scriptsData } = useQuery({
    queryKey: ['scripts', 'filter'],
    queryFn: () => scriptApi.list(1, 100),
  });
  const { data: hostsData } = useQuery({
    queryKey: ['hosts', 'filter'],
    queryFn: () => hostApi.list(1, 100),
  });

  const handleViewDetail = (executionId: string) => {
    navigate(`/operations/executions/${executionId}`);
  };

  const handleSubmitSuccess = (executionId: string) => {
    navigate(`/operations/executions/${executionId}`);
  };

  const handleTimeRangeChange = (key: string) => {
    setTimeRangeKey(key);
    if (key === '自定义') {
      return;
    }
    const preset = rangePresets[key];
    if (preset === null) {
      // '全部' - clear time filter
      setFilters((prev) => ({
        ...prev,
        rangeStart: '',
        rangeEnd: '',
      }));
    } else {
      const [start, end] = preset;
      setFilters((prev) => ({
        ...prev,
        rangeStart: start.toISOString(),
        rangeEnd: end.toISOString(),
      }));
    }
  };

  const handleCustomRangeChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates && dates[0] && dates[1]) {
      setFilters((prev) => ({
        ...prev,
        rangeStart: dates[0]!.startOf('day').toISOString(),
        rangeEnd: dates[1]!.endOf('day').toISOString(),
      }));
    }
  };

  const handleReset = () => {
    setTimeRangeKey('全部');
    setFilters({
      rangeStart: '',
      rangeEnd: '',
      statuses: [],
      scriptIds: [],
      hostIds: [],
    });
  };

  const columns: TableColumnsType<Execution> = [
    {
      title: '执行时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      render: (date: string) => new Date(date).toLocaleString('zh-CN'),
    },
    {
      title: '脚本名',
      dataIndex: 'scriptName',
      key: 'scriptName',
      render: (name: string, record: Execution) => name || `脚本 #${record.scriptId}`,
    },
    {
      title: '目标主机',
      dataIndex: 'hostNames',
      key: 'hostNames',
      render: (hostNames: string[] | undefined) => {
        const names = hostNames || [];
        const count = names.length;
        if (count === 0) {
          return '-';
        }
        const firstName = names[0];
        if (count === 1) {
          return firstName;
        }
        return `${firstName} (+${count - 1} 台)`;
      },
    },
    {
      title: '执行模式',
      dataIndex: 'mode',
      key: 'mode',
      render: (mode: string) => (
        <Tag color={mode === 'parallel' ? 'purple' : 'cyan'}>
          {mode === 'parallel' ? '并行' : '串行'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const config = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
        return <Tag color={config.color}>{config.label}</Tag>;
      },
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: Execution) => (
        <Button
          type="text"
          icon={<EyeOutlined />}
          onClick={() => handleViewDetail(record.executionId)}
        >
          查看详情
        </Button>
      ),
    },
  ];

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">执行历史</h1>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
        >
          提交执行
        </Button>
      </div>

      {/* Filter Bar */}
      <div
        className="bg-white border border-gray-200 rounded p-4 mb-4"
        style={{ borderColor: '#f0f0f0' }}
      >
        {/* Filter Row 1: Time Range */}
        <div className="flex items-center gap-4 mb-4">
          <span className="text-sm font-medium text-gray-600">时间范围:</span>
          <Space.Compact>
            {Object.keys(rangePresets).map((key) => (
              <Button
                key={key}
                type={timeRangeKey === key ? 'primary' : 'default'}
                onClick={() => handleTimeRangeChange(key)}
              >
                {key}
              </Button>
            ))}
            <Button
              type={timeRangeKey === '自定义' ? 'primary' : 'default'}
              onClick={() => handleTimeRangeChange('自定义')}
            >
              自定义
            </Button>
          </Space.Compact>
          {timeRangeKey === '自定义' && (
            <DatePicker.RangePicker
              format="YYYY-MM-DD HH:mm:ss"
              showTime
              onChange={handleCustomRangeChange}
              presets={[
                { label: '今天', value: [dayjs().startOf('day'), dayjs().endOf('day')] },
                { label: '最近7天', value: [dayjs().subtract(7, 'day'), dayjs()] },
                { label: '最近30天', value: [dayjs().subtract(30, 'day'), dayjs()] },
              ]}
            />
          )}
        </div>

        {/* Filter Row 2: Status, Script, Host */}
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">状态:</span>
            <Select
              mode="multiple"
              placeholder="全部状态"
              options={STATUS_OPTIONS}
              value={filters.statuses}
              onChange={(values) => setFilters((prev) => ({ ...prev, statuses: values }))}
              style={{ minWidth: 160 }}
              allowClear
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">脚本:</span>
            <Select
              mode="multiple"
              placeholder="选择脚本"
              showSearch
              filterOption={(input, option) =>
                (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
              }
              onChange={(values) => setFilters((prev) => ({ ...prev, scriptIds: values }))}
              style={{ minWidth: 160 }}
              allowClear
              value={filters.scriptIds}
            >
              {scriptsData?.items.map((script) => (
                <Select.Option key={script.id} value={script.id}>
                  {script.name}
                </Select.Option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-gray-600">主机:</span>
            <Select
              mode="multiple"
              placeholder="选择主机"
              showSearch
              filterOption={(input, option) =>
                (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
              }
              onChange={(values) => setFilters((prev) => ({ ...prev, hostIds: values }))}
              style={{ minWidth: 160 }}
              allowClear
              value={filters.hostIds}
            >
              {hostsData?.items.map((host) => (
                <Select.Option key={host.id} value={host.id}>
                  {host.name}
                </Select.Option>
              ))}
            </Select>
          </div>
          <Button icon={<FilterOutlined />} onClick={handleReset} type="text">
            重置
          </Button>
        </div>
      </div>

      {/* Table */}
      <Table
        columns={columns}
        dataSource={executions}
        rowKey="executionId"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize,
          total,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total) => `共 ${total} 条`,
          onChange: (p, ps) => {
            setPage(p);
            setPageSize(ps);
          },
        }}
      />

      {/* Empty state */}
      {executions.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p>暂无执行记录</p>
          <p className="text-sm">从脚本管理页面提交您的第一次执行</p>
        </div>
      )}

      {/* Submit Modal */}
      <ExecutionSubmitModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSubmitSuccess}
      />
    </div>
  );
}
