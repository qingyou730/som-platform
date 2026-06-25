import { useState, useEffect } from 'react';
import { Layout, Menu, Avatar, Dropdown, Space, Tag } from 'antd';
import type { MenuProps } from 'antd';
import {
  MenuFoldOutlined, MenuUnfoldOutlined, UserOutlined, LogoutOutlined,
  DashboardOutlined, SettingOutlined, LineChartOutlined, AppstoreOutlined,
  ToolOutlined, CloudOutlined, NotificationOutlined, ShareAltOutlined, AuditOutlined,
  RocketOutlined
} from '@ant-design/icons';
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
    if (!item || !('key' in item)) continue;
    const key = String(item.key);
    const children = 'children' in item ? item.children : undefined;
    if (key === selectedKey) return parents;
    if (children?.length) {
      const found = findParentKeys(children as MenuItem[], selectedKey, [...parents, key]);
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
        setMenuItems(transformMenuItems(res.data.data));
        setMenuLoadError(false);
      })
      .catch(() => {
        setMenuItems([]);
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
        onCollapse={(val) => setCollapsed(val)}
        theme="light"
        className="app-sider"
        width={248}
        style={{ height: '100vh', flexShrink: 0, background: '#fff', borderRight: '1px solid #e6edf5' }}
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
          <div style={{ margin: 16, color: '#dc2626', fontSize: 12, lineHeight: '18px' }}>
            菜单加载失败，请刷新页面或检查后端服务。
          </div>
        )}
      </Sider>
      <Layout style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        <Header className="app-header" style={{ background: '#fff', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #e6edf5', flexShrink: 0, height: 64 }}>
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
          <Space size={16}>
            <Tag color="blue" className="app-env-tag">Production Ready</Tag>
            <Dropdown menu={userDropdownItems} placement="bottomRight">
              <Space className="app-user-menu">
                <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#2563eb' }} />
                <span style={{ color: '#333', fontWeight: 500 }}>{user?.username || user?.email}</span>
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content className="app-content" style={{ flex: 1, padding: 24, background: '#f5f7fb', overflow: 'auto' }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
