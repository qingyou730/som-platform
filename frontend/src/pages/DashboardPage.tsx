import { Card, Statistic, Typography, Skeleton, Table, Button, Modal, Tag } from 'antd';
import { UserOutlined, SafetyOutlined, PlayCircleOutlined, CloudServerOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { dashboardApi } from '../api/dashboard';

const { Title } = Typography;

const statusColors: Record<string, string> = {
  success: 'green',
  failed: 'red',
  partial: 'orange',
  cancelled: 'default',
};

export default function DashboardPage() {
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [execModalOpen, setExecModalOpen] = useState(false);

  const { data: onlineUsers = 0, isLoading: onlineLoading } = useQuery({
    queryKey: ['dashboard', 'online-users'],
    queryFn: dashboardApi.getOnlineUsers,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const { data: onlineUsersList = [], isLoading: usersListLoading, refetch: refetchUsersList } = useQuery({
    queryKey: ['dashboard', 'online-users-list'],
    queryFn: dashboardApi.getOnlineUsersList,
    enabled: usersModalOpen,
    staleTime: 30000,
  });

  const { data: activeRoles = 0, isLoading: rolesLoading } = useQuery({
    queryKey: ['dashboard', 'active-roles'],
    queryFn: dashboardApi.getActiveRoles,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const { data: activeRolesList = [], isLoading: rolesListLoading, refetch: refetchRolesList } = useQuery({
    queryKey: ['dashboard', 'active-roles-list'],
    queryFn: dashboardApi.getActiveRolesList,
    enabled: rolesModalOpen,
    staleTime: 30000,
  });

  const { data: execStats, isLoading: execLoading } = useQuery({
    queryKey: ['dashboard', 'execution-stats'],
    queryFn: dashboardApi.getExecutionStats,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const { data: executionsList = [], isLoading: execListLoading, refetch: refetchExecutionsList } = useQuery({
    queryKey: ['dashboard', 'executions-list'],
    queryFn: dashboardApi.getExecutionsList,
    enabled: execModalOpen,
    staleTime: 30000,
  });

  const { data: monitoringNodes = 0, isLoading: monitoringLoading } = useQuery({
    queryKey: ['dashboard', 'monitoring-nodes'],
    queryFn: dashboardApi.getMonitoringNodes,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  return (
    <div>
      <Title level={1} className="mb-6">欢迎使用 SOM-Platform</Title>
      <AnnouncementBanner />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          hoverable
          className="dashboard-clickable-card"
          onClick={() => {
            setUsersModalOpen(true);
            refetchUsersList();
          }}
        >
          {onlineLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic title="在线用户" value={onlineUsers} prefix={<UserOutlined />} />
          )}
        </Card>
        <Card
          hoverable
          className="dashboard-clickable-card"
          onClick={() => {
            setRolesModalOpen(true);
            refetchRolesList();
          }}
        >
          {rolesLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic title="活跃角色" value={activeRoles} prefix={<SafetyOutlined />} />
          )}
        </Card>
        <Card
          hoverable
          className="dashboard-clickable-card"
          onClick={() => {
            setExecModalOpen(true);
            refetchExecutionsList();
          }}
        >
          {execLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic
              title="今日执行"
              value={execStats?.total ?? 0}
              suffix={`/ 成功率: ${execStats?.successRate?.toFixed(1) ?? 0}%`}
              prefix={<PlayCircleOutlined />}
            />
          )}
        </Card>
        <Card>
          {monitoringLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic title="监控节点" value={monitoringNodes} prefix={<CloudServerOutlined />} />
          )}
        </Card>
      </div>
      <Card title="系统状态" className="mt-6">
        <div className="space-y-2">
          <p className="text-gray-600">v2.1 已完成的功能模块：</p>
          <ul className="list-disc list-inside text-gray-500 text-sm space-y-1">
            <li>监控中心 — 监控看板、告警管理、告警规则、Prometheus 配置</li>
            <li>资产管理 — 服务器、服务、标签管理</li>
            <li>Kubernetes — 集群管理、总览、弹性伸缩、Deployment/Service/Pod/ConfigMap/Secret</li>
            <li>运维工具 — 凭证管理、主机管理、脚本管理、执行历史、用户管理、审批、公告</li>
          </ul>
          <p className="text-gray-400 text-sm mt-3">后续版本将持续完善功能...</p>
        </div>
      </Card>

      {/* 在线用户列表 Modal */}
      <Modal
        title="在线用户列表"
        open={usersModalOpen}
        onCancel={() => setUsersModalOpen(false)}
        footer={[
          <Button key="refresh" icon={<ReloadOutlined />} onClick={() => refetchUsersList()}>
            刷新
          </Button>,
          <Button key="close" type="primary" onClick={() => setUsersModalOpen(false)}>
            关闭
          </Button>,
        ]}
      >
        {usersListLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : onlineUsersList.length === 0 ? (
          <p className="text-gray-500 text-center py-8">暂无在线用户</p>
        ) : (
          <Table
            dataSource={onlineUsersList}
            rowKey="id"
            size="small"
            pagination={false}
            columns={[
              { title: '用户名', dataIndex: 'username', key: 'username' },
              { title: '邮箱', dataIndex: 'email', key: 'email' },
              { title: '角色', dataIndex: 'roleName', key: 'roleName' },
              {
                title: '最后活跃',
                dataIndex: 'lastSeen',
                key: 'lastSeen',
                render: (ts: number) => {
                  if (!ts) return '-';
                  const date = new Date(ts * 1000);
                  return date.toLocaleTimeString();
                },
              },
            ]}
          />
        )}
      </Modal>

      {/* 活跃角色列表 Modal */}
      <Modal
        title="活跃角色列表"
        open={rolesModalOpen}
        onCancel={() => setRolesModalOpen(false)}
        footer={[
          <Button key="refresh" icon={<ReloadOutlined />} onClick={() => refetchRolesList()}>
            刷新
          </Button>,
          <Button key="close" type="primary" onClick={() => setRolesModalOpen(false)}>
            关闭
          </Button>,
        ]}
      >
        {rolesListLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : activeRolesList.length === 0 ? (
          <p className="text-gray-500 text-center py-8">今日暂无活跃角色</p>
        ) : (
          <Table
            dataSource={activeRolesList}
            rowKey="roleId"
            size="small"
            pagination={false}
            columns={[
              { title: '角色名称', dataIndex: 'roleName', key: 'roleName' },
              { title: '操作次数', dataIndex: 'actionCount', key: 'actionCount', align: 'right' as const },
            ]}
          />
        )}
      </Modal>

      {/* 今日执行列表 Modal */}
      <Modal
        title="今日执行列表"
        open={execModalOpen}
        onCancel={() => setExecModalOpen(false)}
        width={800}
        footer={[
          <Button key="refresh" icon={<ReloadOutlined />} onClick={() => refetchExecutionsList()}>
            刷新
          </Button>,
          <Button key="close" type="primary" onClick={() => setExecModalOpen(false)}>
            关闭
          </Button>,
        ]}
      >
        {execListLoading ? (
          <Skeleton active paragraph={{ rows: 5 }} />
        ) : executionsList.length === 0 ? (
          <p className="text-gray-500 text-center py-8">今日暂无执行记录</p>
        ) : (
          <Table
            dataSource={executionsList}
            rowKey="id"
            size="small"
            pagination={{ pageSize: 10 }}
            columns={[
              { title: '脚本', dataIndex: 'scriptName', key: 'scriptName', ellipsis: true },
              {
                title: '状态',
                dataIndex: 'status',
                key: 'status',
                render: (status: string) => (
                  <Tag color={statusColors[status] || 'default'}>{status}</Tag>
                ),
              },
              { title: '触发者', dataIndex: 'triggeredBy', key: 'triggeredBy' },
              {
                title: '开始时间',
                dataIndex: 'startedAt',
                key: 'startedAt',
                render: (time: string) => new Date(time).toLocaleTimeString(),
              },
              {
                title: '耗时',
                dataIndex: 'duration',
                key: 'duration',
                render: (sec: number) => `${sec}s`,
              },
            ]}
          />
        )}
      </Modal>
    </div>
  );
}
