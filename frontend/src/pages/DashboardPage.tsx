import { Card, Statistic, Typography, Skeleton } from 'antd';
import { UserOutlined, SafetyOutlined, PlayCircleOutlined, CloudServerOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { AnnouncementBanner } from '../components/AnnouncementBanner';
import { dashboardApi } from '../api/dashboard';

const { Title } = Typography;

export default function DashboardPage() {
  const { data: onlineUsers = 0, isLoading: onlineLoading } = useQuery({
    queryKey: ['dashboard', 'online-users'],
    queryFn: dashboardApi.getOnlineUsers,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const { data: activeRoles = 0, isLoading: rolesLoading } = useQuery({
    queryKey: ['dashboard', 'active-roles'],
    queryFn: dashboardApi.getActiveRoles,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
  });

  const { data: execStats, isLoading: execLoading } = useQuery({
    queryKey: ['dashboard', 'execution-stats'],
    queryFn: dashboardApi.getExecutionStats,
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 2,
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
      <Title level={4} className="mb-6">欢迎使用 SOM-Platform</Title>
      <AnnouncementBanner />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          {onlineLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic title="在线用户" value={onlineUsers} prefix={<UserOutlined />} />
          )}
        </Card>
        <Card>
          {rolesLoading ? (
            <Skeleton active paragraph={{ rows: 1 }} />
          ) : (
            <Statistic title="活跃角色" value={activeRoles} prefix={<SafetyOutlined />} />
          )}
        </Card>
        <Card>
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
        <p className="text-gray-500">Phase 1 基础框架搭建中，更多功能即将上线...</p>
      </Card>
    </div>
  );
}
