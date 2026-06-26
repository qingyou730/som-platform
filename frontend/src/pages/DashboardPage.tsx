import { Card, Skeleton, Table, Button, Tag } from '../components/ui/shadcn-compat';
import { UserOutlined, SafetyOutlined, PlayCircleOutlined, CloudServerOutlined, ReloadOutlined, LineChartOutlined, CloudOutlined, ToolOutlined, AuditOutlined, AppstoreOutlined, BellOutlined, CheckCircleOutlined, ClockCircleOutlined } from '../components/ui/icons';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { dashboardApi, type ExecutionRecord } from '../api/dashboard';
import { Modal } from '../components/ui/shadcn-compat';

const statusColors: Record<string, string> = {
  success: 'green',
  failed: 'red',
  partial: 'orange',
  cancelled: 'default',
  running: 'processing',
  pending: 'default',
};

const statusLabels: Record<string, string> = {
  success: '成功',
  failed: '失败',
  partial: '部分成功',
  cancelled: '已取消',
  running: '执行中',
  pending: '等待中',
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
  visual?: ReactNode;
  trend?: string;
  trendTone?: 'up' | 'down' | 'neutral';
  onClick?: () => void;
}

function formatNumber(value: number | string) {
  if (typeof value === 'number') return value.toLocaleString('zh-CN');
  return value;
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
  visual,
  trend,
  trendTone = 'neutral',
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
              <span className="dashboard-stat-number">{formatNumber(value)}</span>
              {suffix && <span className="dashboard-stat-suffix">{suffix}</span>}
            </div>
            <div className="dashboard-stat-footnote">{footnote}</div>
          </div>
          {(visual || trend) && (
            <div className="dashboard-stat-bottom">
              {visual}
              {trend && <span className={`dashboard-trend ${trendTone}`}>{trend}</span>}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function MiniBars({ values, tone = 'primary' }: { values: number[]; tone?: 'primary' | 'success' | 'warning' | 'neutral' }) {
  return (
    <div className={`dashboard-mini-bars ${tone}`}>
      {values.map((height, index) => (
        <span key={`${height}-${index}`} style={{ height: `${height}%` }} />
      ))}
    </div>
  );
}

function MiniSparkline({ tone = 'primary' }: { tone?: 'primary' | 'success' | 'warning' }) {
  const points = tone === 'warning'
    ? '0,28 18,24 36,30 54,16 72,18 90,10 108,19 126,13'
    : '0,24 18,18 36,21 54,12 72,15 90,7 108,11 126,5';
  return (
    <svg className={`dashboard-sparkline ${tone}`} viewBox="0 0 126 36" role="img" aria-label="趋势图">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getExecutionStatusStats(executions: ExecutionRecord[]) {
  const keys = ['success', 'failed', 'running', 'cancelled'];
  const counts = keys.reduce<Record<string, number>>((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {});
  for (const item of executions) {
    const key = counts[item.status] === undefined ? 'running' : item.status;
    counts[key] += 1;
  }
  const total = executions.length || 1;
  return keys.map((key) => ({
    key,
    label: statusLabels[key],
    count: counts[key],
    percent: Math.round((counts[key] / total) * 100),
  }));
}

export default function DashboardPage() {
  const [usersModalOpen, setUsersModalOpen] = useState(false);
  const [rolesModalOpen, setRolesModalOpen] = useState(false);
  const [execModalOpen, setExecModalOpen] = useState(false);
  const navigate = useNavigate();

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
    staleTime: 30000,
  });

  const { data: monitoringNodes = 0, isLoading: monitoringLoading } = useQuery({
    queryKey: ['dashboard', 'monitoring-nodes'],
    queryFn: dashboardApi.getMonitoringNodes,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const successRate = Math.round(execStats?.successRate ?? 0);
  const executionStatusStats = useMemo(() => getExecutionStatusStats(executionsList), [executionsList]);
  const recentExecutions = executionsList.slice(0, 6);
  const maxRoleActions = Math.max(...activeRolesList.map((role) => role.actionCount), 1);
  const healthScore = Math.round((
    Math.min(successRate, 100) +
    (monitoringNodes > 0 ? 88 : 46) +
    (onlineUsers > 0 ? 82 : 55)
  ) / 3);

  const businessPanels = [
    {
      title: '监控中心',
      desc: '指标、告警、规则与 Prometheus 配置',
      value: monitoringNodes,
      unit: '可观测实例',
      icon: <LineChartOutlined />,
      progress: monitoringNodes > 0 ? 76 : 16,
      route: '/monitoring',
      tone: 'primary',
    },
    {
      title: 'Kubernetes',
      desc: '集群总览、工作负载、日志和 HPA',
      value: monitoringNodes > 0 ? '已接入' : '待接入',
      unit: '集群资源',
      icon: <CloudOutlined />,
      progress: monitoringNodes > 0 ? 68 : 24,
      route: '/kubernetes',
      tone: 'success',
    },
    {
      title: '自动化运维',
      desc: '主机、凭证、脚本与执行历史',
      value: execStats?.total ?? 0,
      unit: '今日执行',
      icon: <ToolOutlined />,
      progress: successRate,
      route: '/operations/executions',
      tone: 'warning',
    },
    {
      title: '工作流审批',
      desc: '编排、审批、条件分支和执行追踪',
      value: activeRoles,
      unit: '活跃角色',
      icon: <AuditOutlined />,
      progress: Math.min(88, Math.max(24, activeRoles * 18)),
      route: '/workflows',
      tone: 'primary',
    },
    {
      title: '资产与 CMDB',
      desc: '资产入口、模型、实例和拓扑关系',
      value: '统一入口',
      unit: '资源台账',
      icon: <AppstoreOutlined />,
      progress: 64,
      route: '/assets',
      tone: 'neutral',
    },
    {
      title: '告警与通知',
      desc: '告警管理、通知规则和系统公告',
      value: executionsList.filter((item) => item.status === 'failed').length,
      unit: '待关注执行',
      icon: <BellOutlined />,
      progress: executionsList.some((item) => item.status === 'failed') ? 42 : 84,
      route: '/monitoring/alerts',
      tone: executionsList.some((item) => item.status === 'failed') ? 'warning' : 'success',
    },
  ];

  return (
    <div className="page-shell dashboard-visual-page">
      <div className="dashboard-hero dashboard-visual-hero">
        <div className="dashboard-hero-content">
          <div>
            <h1 className="dashboard-hero-title">SOM-Platform 运维控制台</h1>
            <div className="dashboard-hero-text">
              聚合监控、Kubernetes、资产、自动化执行与审批工作流，用小面板快速判断生产运行状态。
            </div>
          </div>
          <div className="dashboard-status-pills">
            <span className="dashboard-status-pill">
              <span className="dashboard-status-dot" />
              平台在线
            </span>
            <span className="dashboard-status-pill">60s 自动刷新</span>
            <span className="dashboard-status-pill">成功率 {successRate}%</span>
          </div>
        </div>
      </div>

      <AnnouncementBanner />

      <div className="dashboard-metrics-grid">
        <DashboardStatCard
          title="在线用户"
          value={onlineUsers}
          footnote="最近 10 分钟有活跃请求的用户"
          icon={<UserOutlined />}
          loading={onlineLoading}
          clickable
          visual={<MiniBars values={[28, 46, 34, 58, 42, 72, 52, 38]} />}
          trend={onlineUsers > 0 ? '用户活跃' : '等待访问'}
          trendTone={onlineUsers > 0 ? 'up' : 'neutral'}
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
          visual={<MiniSparkline tone="success" />}
          trend={activeRoles > 0 ? '权限在使用' : '暂无操作'}
          trendTone={activeRoles > 0 ? 'up' : 'neutral'}
          onClick={() => {
            setRolesModalOpen(true);
            refetchRolesList();
          }}
        />
        <DashboardStatCard
          title="今日执行"
          value={execStats?.total ?? 0}
          suffix={`成功率 ${successRate}%`}
          footnote="脚本和工作流执行统计"
          icon={<PlayCircleOutlined />}
          iconTone="warning"
          loading={execLoading}
          clickable
          visual={<MiniBars values={[32, 68, 46, 74, 58, 36, 64, 50]} tone="warning" />}
          trend={successRate >= 80 ? '执行稳定' : '需要关注'}
          trendTone={successRate >= 80 ? 'up' : 'down'}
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
          visual={<MiniSparkline tone="primary" />}
          trend={monitoringNodes > 0 ? '观测正常' : '未发现实例'}
          trendTone={monitoringNodes > 0 ? 'up' : 'neutral'}
        />
      </div>

      <div className="dashboard-panel-grid">
        <Card className="dashboard-panel-card dashboard-health-card" title="运行健康度">
          <div className="dashboard-health-content">
            <div className="dashboard-ring" style={{ '--value': `${healthScore}%` } as React.CSSProperties}>
              <span>{healthScore}</span>
              <small>综合分</small>
            </div>
            <div className="dashboard-health-list">
              <div><span>执行成功率</span><strong>{successRate}%</strong></div>
              <div><span>在线活跃</span><strong>{onlineUsers} 人</strong></div>
              <div><span>监控覆盖</span><strong>{monitoringNodes} 个</strong></div>
            </div>
          </div>
        </Card>

        <Card className="dashboard-panel-card dashboard-execution-card" title="执行质量">
          <div className="dashboard-status-bars">
            {executionStatusStats.map((item) => (
              <div key={item.key} className="dashboard-status-bar-row">
                <div className="dashboard-status-bar-meta">
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </div>
                <div className={`dashboard-status-track ${item.key}`}>
                  <span style={{ width: `${Math.max(item.percent, item.count > 0 ? 8 : 0)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="dashboard-panel-card dashboard-roles-card" title="角色活跃排行">
          {rolesListLoading ? (
            <Skeleton active paragraph={{ rows: 4 }} />
          ) : activeRolesList.length === 0 ? (
            <div className="dashboard-empty-panel">暂无角色操作记录</div>
          ) : (
            <div className="dashboard-role-list">
              {activeRolesList.slice(0, 5).map((role) => (
                <div key={role.roleId} className="dashboard-role-row">
                  <div className="dashboard-role-meta">
                    <span>{role.roleName}</span>
                    <strong>{role.actionCount}</strong>
                  </div>
                  <div className="dashboard-role-track">
                    <span style={{ width: `${Math.max(8, (role.actionCount / maxRoleActions) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="dashboard-panel-card" title="业务模块小面板">
        <div className="dashboard-module-grid">
          {businessPanels.map((panel) => (
            <button
              key={panel.title}
              type="button"
              className={`dashboard-module-card ${panel.tone}`}
              onClick={() => navigate(panel.route)}
            >
              <span className="dashboard-module-icon">{panel.icon}</span>
              <span className="dashboard-module-copy">
                <strong>{panel.title}</strong>
                <small>{panel.desc}</small>
              </span>
              <span className="dashboard-module-value">
                <strong>{formatNumber(panel.value)}</strong>
                <small>{panel.unit}</small>
              </span>
              <span className="dashboard-module-track">
                <span style={{ width: `${panel.progress}%` }} />
              </span>
            </button>
          ))}
        </div>
      </Card>

      <div className="dashboard-bottom-grid">
        <Card className="dashboard-panel-card" title="最近执行流">
          {execListLoading ? (
            <Skeleton active paragraph={{ rows: 5 }} />
          ) : recentExecutions.length === 0 ? (
            <div className="dashboard-empty-panel">暂无执行记录</div>
          ) : (
            <div className="dashboard-exec-list">
              {recentExecutions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="dashboard-exec-row"
                  onClick={() => navigate(`/operations/executions/${item.id}`)}
                >
                  <span className={`dashboard-exec-dot ${item.status}`} />
                  <span className="dashboard-exec-main">
                    <strong>{item.scriptName || '未命名执行'}</strong>
                    <small>{item.triggeredBy || '-'} · {new Date(item.startedAt).toLocaleTimeString()}</small>
                  </span>
                  <Tag color={statusColors[item.status] || 'default'}>{statusLabels[item.status] || item.status}</Tag>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="dashboard-panel-card" title="运维工作台">
          <div className="dashboard-workbench-grid">
            <button type="button" onClick={() => navigate('/operations/hosts')}>
              <ToolOutlined />
              <strong>主机与脚本</strong>
              <span>执行入口</span>
            </button>
            <button type="button" onClick={() => navigate('/monitoring/alert-rules')}>
              <BellOutlined />
              <strong>告警规则</strong>
              <span>策略管理</span>
            </button>
            <button type="button" onClick={() => navigate('/kubernetes/overview')}>
              <CloudOutlined />
              <strong>集群总览</strong>
              <span>K8s 状态</span>
            </button>
            <button type="button" onClick={() => navigate('/approvals')}>
              <AuditOutlined />
              <strong>审批中心</strong>
              <span>流程处理</span>
            </button>
          </div>
          <div className="dashboard-checklist">
            <div><CheckCircleOutlined /><span>统一入口：监控、自动化、审批可联动</span></div>
            <div><ClockCircleOutlined /><span>刷新节奏：核心指标 60 秒内自动更新</span></div>
          </div>
        </Card>
      </div>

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
                render: (status: string) => <Tag color={statusColors[status] || 'default'}>{statusLabels[status] || status}</Tag>,
              },
              { title: '触发者', dataIndex: 'triggeredBy', key: 'triggeredBy' },
              { title: '开始时间', dataIndex: 'startedAt', key: 'startedAt', render: (time: string) => new Date(time).toLocaleTimeString() },
              { title: '耗时', dataIndex: 'duration', key: 'duration', render: (sec: number) => `${sec}s` },
            ]}
          />
        )}
      </Modal>
    </div>
  );
}
