import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Table, Tag, Typography, Button, Space } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { cmdbApi, type ChangeRecord } from '../../api/cmdb';

const { Title } = Typography;

const ACTION_LABELS: Record<string, string> = {
  create: '创建', update: '更新', delete: '删除', relate: '关联', import: '导入',
};
const ACTION_COLORS: Record<string, string> = {
  create: 'green', update: 'blue', delete: 'red', relate: 'orange', import: 'purple',
};
const TARGET_LABELS: Record<string, string> = {
  model: '模型', instance: '实例', relation: '关联', topology: '拓扑', migration: '迁移',
};

export default function ChangeRecordsPage() {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['cmdb-changes', page],
    queryFn: () => cmdbApi.listChangeRecords({ page, pageSize: 20 }),
  });

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <Title level={4} className="!mb-4">变更记录</Title>
      <Table
        dataSource={data?.list || []}
        rowKey="id"
        loading={isLoading}
        pagination={{
          current: page,
          pageSize: 20,
          total: data?.total || 0,
          onChange: setPage,
          showTotal: t => `共 ${t} 条`,
          showSizeChanger: false,
        }}
        onRow={(record) => ({
          onClick: () => navigate(`/cmdb/changes/${record.id}`),
          style: { cursor: 'pointer' },
        })}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 60 },
          { title: '操作人', dataIndex: 'operator', width: 120 },
          {
            title: '操作', dataIndex: 'action', width: 100,
            render: (v: string) => <Tag color={ACTION_COLORS[v]}>{ACTION_LABELS[v] || v}</Tag>,
          },
          {
            title: '目标', dataIndex: 'targetType', width: 100,
            render: (v: string) => TARGET_LABELS[v] || v,
          },
          { title: '目标名称', dataIndex: 'targetName', ellipsis: true },
          {
            title: '时间', dataIndex: 'createdAt', width: 180,
            render: (v: string) => v ? new Date(v).toLocaleString() : '-',
          },
        ]}
      />
    </div>
  );
}
