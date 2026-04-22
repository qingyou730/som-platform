import { Tabs } from 'antd';
import { ServerTable } from './components/ServerTable';
import { ServiceTable } from './components/ServiceTable';
import { TagManager } from './components/TagManager';

const { TabPane } = Tabs;

export default function AssetOverview() {
  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-semibold">资产管理</h1>
      </div>

      {/* Tabs */}
      <div className="bg-white p-4 rounded-lg shadow">
        <Tabs defaultActiveKey="servers">
          <TabPane tab="服务器" key="servers">
            <ServerTable />
          </TabPane>
          <TabPane tab="服务" key="services">
            <ServiceTable />
          </TabPane>
          <TabPane tab="标签" key="tags">
            <TagManager />
          </TabPane>
        </Tabs>
      </div>
    </div>
  );
}