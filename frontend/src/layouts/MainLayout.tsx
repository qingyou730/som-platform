import { useState, useEffect } from 'react';
import { Layout, Menu, Avatar, Dropdown, Space, Tag } from '../components/ui/shadcn-compat';
import type { MenuProps } from '../components/ui/shadcn-compat';
import {
  MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined, LogoutOutlined,
  DashboardOutlined, SettingOutlined, LineChartOutlined, AppstoreOutlined,
  ToolOutlined, CloudOutlined, NotificationOutlined, ShareAltOutlined, AuditOutlined,
  RocketOutlined
} from '../components/ui/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import api from '../api/client';
import type { MenuItem as ApiMenuItem, ApiResponse } from '../types';

const { Header, Sider, Content } = Layout;
type MenuItem = Required<MenuProps>['items'][number];

const iconMap: Record<string, React.ReactNode> = {
  dashboard: <DashboardOutlined />,
  setting: <SettingOutlined />,
  monitoring: <LineChartOutlined />,
  appstore: <AppstoreOutlined />,
  assets: <AppstoreOutlined />,
  operations: <ToolOutlined />,
  kubernetes: <CloudOutlined />,
  notifications: <NotificationOutlined />,
  workflow: <ShareAltOutlined />,
  delivery: <RocketOutlined />,
  audit: <AuditOutlined />,
};

function transformMenuItems(items: ApiMenuItem[]): MenuItem[] {
  return items.map(item => ({
    key: item.path || `menu-${item.id}`,
    icon: item.icon ? (iconMap[item.icon] || <SettingOutlined />) : undefined,
    label: item.name,
    children: item.children ? transformMenuItems(item.children) : undefined,
  }));
}

function buildSidebarGroups(overviewItems: MenuItem[], workspaceItems: MenuItem[], systemItems: MenuItem[]): MenuItem[] {
  return [
    { type: 'group', label: '总览', children: overviewItems },
    { type: 'group', label: '工作区', children: workspaceItems },
    { type: 'group', label: '系统', children: systemItems },
  ].filter(group => group.children.length > 0) as MenuItem[];
}

function getWorkflowMenu(): MenuItem {
  return {
    key: 'workflow',
    icon: <ShareAltOutlined />,
    label: '工作流',
    children: [
      { key: '/workflows', label: '工作流列表' },
      { key: '/approvals', label: '审批管理', icon: <AuditOutlined /> },
    ],
  };
}

function getOperationsMenu(): MenuItem {
  return {
    key: 'operations',
    icon: <ToolOutlined />,
    label: '运维',
    children: [
      { key: '/operations/credentials', label: '凭证管理' },
      { key: '/operations/hosts', label: '主机管理' },
      { key: '/operations/scripts', label: '脚本管理' },
      { key: '/operations/executions', label: '执行历史' },
      { key: '/operations/users', label: '用户管理' },
      { key: '/operations/pending-users', label: '用户审批' },
      { key: '/announcements', label: '系统公告' },
    ],
  };
}

function getKubernetesMenu(): MenuItem {
  return {
    key: 'kubernetes',
    icon: <CloudOutlined />,
    label: 'Kubernetes',
    children: [
      { key: '/kubernetes', label: '集群管理' },
      { key: '/kubernetes/overview', label: '集群总览' },
      {
        key: 'kubernetes-workloads',
        label: 'Workloads',
        children: [
          { key: '/kubernetes/workloads/namespaces/:namespace/pods', label: 'Pods' },
          { key: '/kubernetes/workloads/namespaces/:namespace/deployments', label: 'Deployments' },
          { key: '/kubernetes/workloads/namespaces/:namespace/services', label: 'Services' },
          { key: '/kubernetes/workloads/namespaces/:namespace/configmaps', label: 'ConfigMaps' },
          { key: '/kubernetes/workloads/namespaces/:namespace/secrets', label: 'Secrets' },
        ],
      },
      { key: '/kubernetes/workloads/hpa', label: '弹性伸缩' },
    ],
  };
}

function getSystemManagementMenu(): MenuItem {
  return {
    key: 'system',
    icon: <SettingOutlined />,
    label: '系统管理',
    children: [
      { key: '/settings', label: '系统设置' },
    ],
  };
}

function getHardcodedMenuKeys() {
  return new Set([
    '/operations/credentials',
    '/operations/hosts',
    '/operations/scripts',
    '/operations/executions',
    '/operations/users',
    '/operations/pending-users',
    '/announcements',
    '/kubernetes',
    '/kubernetes/overview',
    '/kubernetes/workloads/namespaces/:namespace/pods',
    '/kubernetes/workloads/namespaces/:namespace/deployments',
    '/kubernetes/workloads/namespaces/:namespace/services',
    '/kubernetes/workloads/namespaces/:namespace/configmaps',
    '/kubernetes/workloads/namespaces/:namespace/secrets',
    '/kubernetes/workloads/hpa',
    '/workflows',
    '/approvals',
  ]);
}

function getFallbackMenuItems(): MenuItem[] {
  const fallbackOverviewItems: MenuItem[] = [
    { key: '/', icon: <DashboardOutlined />, label: '仪表盘' },
    {
      key: 'monitoring',
      icon: <LineChartOutlined />,
      label: '监控中心',
      children: [
        { key: '/monitoring', label: '监控看板' },
        { key: '/monitoring/alerts', label: '告警管理' },
        { key: '/monitoring/alert-rules', label: '告警规则' },
        { key: '/monitoring/configs', label: 'Prometheus 配置' },
      ],
    },
    {
      key: 'assets',
      icon: <AppstoreOutlined />,
      label: '资产管理',
      children: [
        { key: '/assets', label: '资产概览' },
      ],
    },
  ];

  return buildSidebarGroups(
    fallbackOverviewItems,
    [getKubernetesMenu(), getWorkflowMenu(), getOperationsMenu()],
    [getSystemManagementMenu()]
  );
}

function getSelectedMenuKey(pathname: string): string {
  if (pathname.startsWith('/delivery/releases/')) return '/delivery/releases';
  if (pathname.startsWith('/operations/executions/')) return '/operations/executions';
  if (/^\/cmdb\/instances\/\d+/.test(pathname)) return '/cmdb/instances';
  if (/^\/cmdb\/changes\/\d+/.test(pathname)) return '/cmdb/changes';
  if (/^\/kubernetes\/workloads\/hpa\/.+/.test(pathname)) return '/kubernetes/workloads/hpa';
  if (/^\/kubernetes\/workloads\/namespaces\/[^/]+\/pods\/.+/.test(pathname)) {
    return '/kubernetes/workloads/namespaces/:namespace/pods';
  }
  if (/^\/kubernetes\/workloads\/namespaces\/[^/]+\/deployments\/.+/.test(pathname)) {
    return '/kubernetes/workloads/namespaces/:namespace/deployments';
  }
  if (/^\/kubernetes\/workloads\/namespaces\/[^/]+\/services\/.+/.test(pathname)) {
    return '/kubernetes/workloads/namespaces/:namespace/services';
  }
  if (/^\/kubernetes\/workloads\/namespaces\/[^/]+\/configmaps/.test(pathname)) {
    return '/kubernetes/workloads/namespaces/:namespace/configmaps';
  }
  if (/^\/kubernetes\/workloads\/namespaces\/[^/]+\/secrets/.test(pathname)) {
    return '/kubernetes/workloads/namespaces/:namespace/secrets';
  }
  return pathname;
}

function findParentKeys(items: MenuItem[], selectedKey: string, parents: string[] = []): string[] {
  for (const item of items) {
    if (!item) continue;

    const hasKey = 'key' in item;
    const key = hasKey ? String(item.key) : undefined;
    const children = 'children' in item ? item.children : undefined;
    if (key === selectedKey) return parents;
    if (children?.length) {
      const nextParents = key ? [...parents, key] : parents;
      const found = findParentKeys(children as MenuItem[], selectedKey, nextParents);
      if (found.length) return found;
    }
  }
  return [];
}

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuLoadError, setMenuLoadError] = useState(false);
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api.get<ApiResponse<ApiMenuItem[]>>('/menus')
      .then(res => {
        const items = transformMenuItems(res.data.data);
        const hardcodedKeys = getHardcodedMenuKeys();
        const filteredItems = items.filter(item => item && 'key' in item && !hardcodedKeys.has(String(item.key)));
        setMenuItems(buildSidebarGroups(
          filteredItems,
          [getWorkflowMenu(), getKubernetesMenu(), getOperationsMenu()],
          [getSystemManagementMenu()]
        ));
        setMenuLoadError(false);
      })
      .catch(() => {
        setMenuItems(getFallbackMenuItems());
        setMenuLoadError(true);
      });
  }, []);

  const selectedMenuKey = getSelectedMenuKey(location.pathname);

  useEffect(() => {
    const parentKeys = findParentKeys(menuItems, selectedMenuKey);
    if (parentKeys.length) {
      setOpenKeys((keys) => Array.from(new Set([...keys, ...parentKeys])));
    }
  }, [menuItems, selectedMenuKey]);

  const userDropdownItems = {
    items: [
      { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
    ],
    onClick: async ({ key }: { key: string }) => {
      if (key === 'logout') {
        await logout();
        navigate('/login');
      }
    },
  };

  return (
    <Layout className="app-shell" style={{ display: 'flex', flexDirection: 'row', height: '100vh', minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        collapsedWidth={68}
        onCollapse={(val) => setCollapsed(val)}
        trigger={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
        theme="light"
        className="app-sider app-sider-raple"
        width={224}
        style={{ height: '100vh', flexShrink: 0, background: '#fff', borderRight: '1px solid #f1f2f4' }}
        breakpoint="lg"
        onBreakpoint={(broken) => setCollapsed(broken)}
      >
        <div className={`app-brand ${collapsed ? 'app-brand-collapsed' : ''}`}>
          {collapsed ? (
            <span className="app-brand-compact">SOM</span>
          ) : (
            <div className="app-brand-copy">
              <span className="app-brand-title">SOM-Platform</span>
              <span className="app-brand-subtitle">运维管理控制台</span>
            </div>
          )}
        </div>
        <Menu
          theme="light"
          mode="inline"
          className="app-menu"
          selectedKeys={[selectedMenuKey]}
          openKeys={openKeys}
          items={menuItems}
          onClick={({ key }) => key.startsWith('/') && navigate(key)}
          onOpenChange={(keys) => setOpenKeys(keys as string[])}
        />
        {menuLoadError && !collapsed && (
          <div style={{ margin: 16, color: '#ed1912', fontSize: 12, lineHeight: '18px', letterSpacing: '-0.24px' }}>
            菜单加载失败，请刷新页面或检查后端服务。
          </div>
        )}
      </Sider>
      <Layout style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <Header className="app-header" style={{ background: '#fff', padding: '0 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f2f4', flexShrink: 0, height: 58 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {collapsed
              ? <MenuUnfoldOutlined className="app-header-icon" onClick={() => setCollapsed(false)} />
              : <MenuFoldOutlined className="app-header-icon" onClick={() => setCollapsed(true)} />
            }
            <div className="app-header-copy">
              <span className="app-header-title">运维管理控制台</span>
              <span className="app-header-subtitle">统一管理监控、Kubernetes、自动化执行与审批</span>
            </div>
          </div>
          <Space size={14}>
            <Tag color="blue" className="app-env-tag">平台在线</Tag>
            <Dropdown menu={userDropdownItems} placement="bottomRight">
              <Space className="app-user-menu">
                <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#17191d' }} />
                <span className="app-user-name">{user?.username || user?.email}</span>
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content className="app-content" style={{ flex: 1, padding: 24, background: '#f7f8fa', overflow: 'auto' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
