import { Card, Skeleton, Table, Button, Modal, Tag } from 'antd';
import { UserOutlined, SafetyOutlined, PlayCircleOutlined, CloudServerOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { dashboardApi } from '../api/dashboard';

const statusColors: Record<string, string> = {
  success: 'green',
  failed: 'red',
  partial: 'orange',
  cancelled: 'default',
};

interface DashboardStatCardProps {
  title: string;
  value: number | string;
  suffix?: string;
  footnote: string;
  icon: ReactNode;
  iconTone?: 'primary' | 'success' | 'warning' | 'neutral';
  loading?: boolean;
  clickable?: boolean;
  onClick?: () => void;
}

function DashboardStatCard({
  title,
  value,
  suffix,
  footnote,
  icon,
  iconTone = 'primary',
  loading,
  clickable,
  onClick,
}: DashboardStatCardProps) {
  return (
    <Card
      hoverable={clickable}
      className={`dashboard-stat-card ${clickable ? 'dashboard-clickable-card' : ''}`}
      onClick={onClick}
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (
        <div className="dashboard-stat-body">
          <div className="dashboard-stat-top">
            <span className="dashboard-stat-label">{title}</span>
            <span className={`dashboard-stat-icon ${iconTone}`}>{icon}</span>
          </div>
          <div>
            <div className="dashboard-stat-value">
              <span className="dashboard-stat-number">{value}</span>
              {suffix && <span className="dashboard-stat-suffix">{suffix}</span>}
            </div>
            <div className="dashboard-stat-footnote">{footnote}</div>
          </div>
        </div>
      )}
    </Card>
  );
}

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
    <div className="page-shell">
      <div className="dashboard-hero">
        <div className="dashboard-hero-content">
          <div>
            <h1 className="dashboard-hero-title">SOM-Platform 运维控制台</h1>
            <div className="dashboard-hero-text">
              汇聚监控、Kubernetes、资产、自动化执行和审批流程，保持团队对生产状态的共同视角。
            </div>
          </div>
          <div className="dashboard-status-pills">
            <span className="dashboard-status-pill">
              <span className="dashboard-status-dot" />
              平台在线
            </span>
            <span className="dashboard-status-pill">60s 自动刷新</span>
            <span className="dashboard-status-pill">v2.3 规划中</span>
          </div>
        </div>
      </div>

      <AnnouncementBanner />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <DashboardStatCard
          title="在线用户"
          value={onlineUsers}
          footnote="最近 10 分钟有活跃请求的用户"
          icon={<UserOutlined />}
          loading={onlineLoading}
          clickable
          onClick={() => {
            setUsersModalOpen(true);
            refetchUsersList();
          }}
        />
        <DashboardStatCard
          title="活跃角色"
          value={activeRoles}
          footnote="今日产生操作记录的角色数"
          icon={<SafetyOutlined />}
          iconTone="success"
          loading={rolesLoading}
          clickable
          onClick={() => {
            setRolesModalOpen(true);
            refetchRolesList();
          }}
        />
        <DashboardStatCard
          title="今日执行"
          value={execStats?.total ?? 0}
          suffix={`成功率 ${execStats?.successRate?.toFixed(1) ?? 0}%`}
          footnote="脚本和工作流执行统计"
          icon={<PlayCircleOutlined />}
          iconTone="warning"
          loading={execLoading}
          clickable
          onClick={() => {
            setExecModalOpen(true);
            refetchExecutionsList();
          }}
        />
        <DashboardStatCard
          title="监控节点"
          value={monitoringNodes}
          footnote="Prometheus 当前可观测实例"
          icon={<CloudServerOutlined />}
          iconTone="neutral"
          loading={monitoringLoading}
        />
      </div>

      <Card title="系统状态">
        <div className="system-status-grid">
          <div className="system-status-item">
            <strong>监控中心</strong>
            <span>监控看板、告警管理、告警规则、Prometheus 配置</span>
          </div>
          <div className="system-status-item">
            <strong>Kubernetes</strong>
            <span>集群管理、资源详情、日志流、HPA 弹性伸缩</span>
          </div>
          <div className="system-status-item">
            <strong>自动化运维</strong>
            <span>凭证、主机、脚本、执行历史和实时输出</span>
          </div>
          <div className="system-status-item">
            <strong>工作流审批</strong>
            <span>可视化编排、条件分支、人工审批和执行追踪</span>
          </div>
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
