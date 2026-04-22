import { Spin } from 'antd';
import { LoadingOutlined } from '@ant-design/icons';

export function GlobalLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spin indicator={<LoadingOutlined style={{ fontSize: 36 }} spin />} description="加载中..." />
    </div>
  );
}
