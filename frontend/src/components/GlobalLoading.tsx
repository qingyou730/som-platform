import { Spin } from './ui/shadcn-compat';
import { LoadingOutlined } from './ui/icons';

export function GlobalLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <Spin indicator={<LoadingOutlined style={{ fontSize: 36 }} spin />} description="加载中..." />
    </div>
  );
}
