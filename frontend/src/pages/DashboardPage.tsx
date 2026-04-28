import { Card, Col, Row, Statistic, Typography } from 'antd';
import { UserOutlined, SafetyOutlined, FileTextOutlined, CloudServerOutlined } from '@ant-design/icons';
import { AnnouncementBanner } from '../components/AnnouncementBanner';

const { Title } = Typography;

export default function DashboardPage() {
  return (
    <div>
      <Title level={4} className="mb-6">欢迎使用 SOM-Platform</Title>
      <AnnouncementBanner />
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="在线用户" value={0} prefix={<UserOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="活跃角色" value={0} prefix={<SafetyOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="审计日志" value={0} prefix={<FileTextOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="监控节点" value={0} prefix={<CloudServerOutlined />} /></Card>
        </Col>
      </Row>
      <Card title="系统状态" className="mt-6">
        <p className="text-gray-500">Phase 1 基础框架搭建中，更多功能即将上线...</p>
      </Card>
    </div>
  );
}
