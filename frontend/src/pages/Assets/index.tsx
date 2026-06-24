import { Tabs } from 'antd';
import { ServerTable } from './components/ServerTable';
import { ServiceTable } from './components/ServiceTable';
import { TagManager } from './components/TagManager';

export default function AssetOverview() {
  const items = [
    { key: 'servers', label: '服务器', children: <ServerTable /> },
    { key: 'services', label: '服务', children: <ServiceTable /> },
    { key: 'tags', label: '标签', children: <TagManager /> },
  ];

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">资产管理</h1>
          <p className="page-subtitle">集中维护服务器、业务服务和资产标签，支撑监控与自动化执行。</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
        <Tabs defaultActiveKey="servers" items={items} />
      </div>
    </div>
  );
}
