import { Card, Statistic, Row, Col, Table, Button, Spin, Empty, Typography } from '../../components/ui/shadcn-compat';
import { DatabaseOutlined, AppstoreOutlined, LinkOutlined, ReloadOutlined } from '../../components/ui/icons';
import { useQuery } from '@tanstack/react-query';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { cmdbApi } from '../../api/cmdb';

const { Title } = Typography;

const STATUS_COLORS: Record<string, string> = {
  normal: '#16a34a', maintenance: '#f59e0b', offline: '#e4e4e7', unknown: '#e4e4e7',
};
const STATUS_LABELS: Record<string, string> = {
  normal: '正常', maintenance: '维护中', offline: '已下线', unknown: '未知',
};
const PIE_COLORS = ['#18181b', '#16a34a', '#f59e0b', '#ef4444', '#27272a', '#06b6d4', '#ff82ac', '#ff8f00'];

export default function CMDBReports() {
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['cmdb', 'overview-stats'],
    queryFn: () => cmdbApi.getOverviewStats(),
  });

  if (isLoading) return <div className="p-6 flex justify-center"><Spin size="large" /></div>;
  if (!data) return <div className="p-6"><Empty description="暂无数据" /></div>;

  const statusData = (data.statusDistribution || []).map(s => ({
    name: STATUS_LABELS[s.status] || s.status,
    value: s.count,
    color: STATUS_COLORS[s.status] || '#e4e4e7',
  }));

  const modelData = (data.byModel || []).map((m, i) => ({
    name: m.modelName,
    count: m.count,
    fill: PIE_COLORS[i % PIE_COLORS.length],
  }));

  return (
    <div className="page-shell">
      <div className="mb-4 flex justify-between items-center">
        <Title level={4} className="!mb-0">CMDB 报表</Title>
        <Button icon={<ReloadOutlined />} onClick={() => refetch()} loading={isLoading}>刷新</Button>
      </div>

      {/* Top 3 Stat Cards */}
      <Row gutter={16} className="mb-6">
        <Col span={8}>
          <Card>
            <Statistic title="总实例数" value={data.totalInstances} prefix={<DatabaseOutlined />} valueStyle={{ color: '#18181b' }} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="总模型数" value={data.totalModels} prefix={<AppstoreOutlined />} valueStyle={{ color: '#16a34a' }} />
          </Card>
        </Col>
        <Col span={8}>
          <Card>
            <Statistic title="总关联数" value={data.totalRelations} prefix={<LinkOutlined />} valueStyle={{ color: '#f59e0b' }} />
          </Card>
        </Col>
      </Row>

      {/* Charts */}
      <Row gutter={16}>
        <Col span={12}>
          <Card title="实例状态分布" className="mb-4">
            {statusData.length === 0 ? (
              <Empty description="暂无数据" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%" cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {statusData.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col span={12}>
          <Card title="各模型实例数" className="mb-4">
            {modelData.length === 0 ? (
              <Empty description="暂无数据" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={modelData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="count" name="实例数" radius={[4, 4, 0, 0]}>
                    {modelData.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
      </Row>

      {/* Model Table */}
      <Card title="模型统计明细">
        <Table
          dataSource={modelData}
          rowKey="name"
          pagination={false}
          columns={[
            { title: '模型名称', dataIndex: 'name' },
            { title: '实例数量', dataIndex: 'count', sorter: (a, b) => a.count - b.count, defaultSortOrder: 'descend' },
          ]}
        />
      </Card>
    </div>
  );
}
