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
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">资产管理</h1>
      </div>

      {/* Tabs */}
      <div className="bg-white p-4 rounded-lg shadow">
        <Tabs defaultActiveKey="servers" items={items} />
      </div>
    </div>
  );
}