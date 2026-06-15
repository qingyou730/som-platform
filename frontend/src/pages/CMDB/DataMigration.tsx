import { useState } from 'react';
import { Card, Button, Statistic, Row, Col, message, Space, Divider, Typography, Alert } from 'antd';
import { DatabaseOutlined, CloudServerOutlined, AppstoreOutlined } from '@ant-design/icons';
import { cmdbApi } from '../../api/cmdb';

const { Title, Text } = Typography;

export default function DataMigration() {
  const [migratingServers, setMigratingServers] = useState(false);
  const [migratingServices, setMigratingServices] = useState(false);
  const [result, setResult] = useState<{ servers?: number; services?: number }>({});

  const migrateServers = async () => {
    setMigratingServers(true);
    try {
      const res = await cmdbApi.migrateServers?.();
      const count = res?.count ?? 0;
      setResult(prev => ({ ...prev, servers: count }));
      message.success(`服务器数据迁移完成，共导入 ${count} 条`);
    } catch (err: any) {
      message.error(err?.response?.data?.message || '迁移失败');
    } finally {
      setMigratingServers(false);
    }
  };

  const migrateServices = async () => {
    setMigratingServices(true);
    try {
      const res = await cmdbApi.migrateServices?.();
      const count = res?.count ?? 0;
      setResult(prev => ({ ...prev, services: count }));
      message.success(`服务数据迁移完成，共导入 ${count} 条`);
    } catch (err: any) {
      message.error(err?.response?.data?.message || '迁移失败');
    } finally {
      setMigratingServices(false);
    }
  };

  return (
    <div className="p-6 bg-gray-50 min-h-[calc(100vh-64px)]">
      <div className="mb-6">
        <Title level={4} className="!mb-1">数据迁移</Title>
        <Text type="secondary">将现有资产模块（servers/services）的数据迁移到 CMDB</Text>
      </div>

      <Alert
        message="迁移说明"
        description="迁移操作将读取现有 servers 表和 services 表的数据，转换为 CMDB 配置实例。迁移前请确保已通过 AutoMigrate 初始化了 server 和 application 模型。旧数据不会被删除。"
        type="info"
        showIcon
        className="mb-6"
      />

      <Row gutter={24}>
        <Col span={12}>
          <Card
            title={<Space><CloudServerOutlined /> 服务器迁移</Space>}
            actions={[
              <Button
                type="primary"
                icon={<DatabaseOutlined />}
                loading={migratingServers}
                onClick={migrateServers}
                key="migrate"
              >
                {migratingServers ? '迁移中...' : '开始迁移'}
              </Button>,
            ]}
          >
            <Space direction="vertical" className="w-full">
              <Text>将 servers 表的数据迁移到 CMDB server 模型实例</Text>
              {result.servers !== undefined && (
                <Statistic
                  title="已迁移"
                  value={result.servers}
                  suffix="台服务器"
                  valueStyle={{ color: '#16a34a' }}
                />
              )}
            </Space>
          </Card>
        </Col>

        <Col span={12}>
          <Card
            title={<Space><AppstoreOutlined /> 服务迁移</Space>}
            actions={[
              <Button
                type="primary"
                icon={<DatabaseOutlined />}
                loading={migratingServices}
                onClick={migrateServices}
                key="migrate"
              >
                {migratingServices ? '迁移中...' : '开始迁移'}
              </Button>,
            ]}
          >
            <Space direction="vertical" className="w-full">
              <Text>将 services 表的数据迁移到 CMDB application 模型实例</Text>
              {result.services !== undefined && (
                <Statistic
                  title="已迁移"
                  value={result.services}
                  suffix="个服务"
                  valueStyle={{ color: '#16a34a' }}
                />
              )}
            </Space>
          </Card>
        </Col>
      </Row>

      <Divider />

      <Card title="迁移后操作">
        <Space direction="vertical">
          <Text>1. 迁移完成后，请到「配置实例」页面验证数据是否正确</Text>
          <Text>2. 将实例分配到对应的「业务拓扑」节点</Text>
          <Text>3. 确认数据无误后，旧「资产管理」模块可下线</Text>
        </Space>
      </Card>
    </div>
  );
}
