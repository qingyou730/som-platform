import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, Space, Typography, Empty } from '../../components/ui/shadcn-compat';
import { ArrowLeftOutlined, ReloadOutlined } from '../../components/ui/icons';
import { ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { cmdbApi } from '../../api/cmdb';
import { notify as message } from '../../lib/notify';
import { Select } from '../../components/ui/shadcn-compat';

const { Title } = Typography;

function CMDBCustomNode({ data }: any) {
  const colors: any = { normal: '#16a34a', maintenance: '#f59e0b', offline: '#e4e4e7' };
  return (
    <div style={{
      background: '#fff', border: `2px solid ${colors[data.status] || '#e4e4e7'}`,
      borderRadius: 8, padding: '10px 16px', minWidth: 140, boxShadow: '0 4px 16px rgba(17, 24, 39, 0.04)',
    }}>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{data.label}</div>
      <div style={{ fontSize: 11, color: '#9ca3af' }}>{data.modelName}</div>
    </div>
  );
}

const nodeTypes = { cmdbNode: CMDBCustomNode };

export default function TopologyGraphPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [instances, setInstances] = useState<any[]>([]);
  const [models, setModels] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | undefined>(id ? parseInt(id) : undefined);
  const [graphData, setGraphData] = useState<{ nodes: any[]; edges: any[] } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([cmdbApi.listModels(), cmdbApi.listInstances({ page: 1, pageSize: 9999 })]).then(([mr, ir]) => {
      setModels(Array.isArray(mr) ? mr : []);
      setInstances(Array.isArray(ir.list) ? ir.list : []);
    }).catch(() => {});
  }, []);

  const modelMap: any = {};
  models.forEach((m: any) => { if (m.id) modelMap[m.id] = m.displayName; });

  useEffect(() => {
    if (!selectedId) { setGraphData(null); return; }
    let cancelled = false;
    setLoading(true);
    cmdbApi.getInstanceGraph(selectedId).then((graph) => {
      if (cancelled) return;
      if (!graph || !graph.nodes || graph.nodes.length === 0) { setGraphData(null); return; }
      const cx = 250, cy = 200, r = Math.max(140, graph.nodes.length * 50);
      setGraphData({
        nodes: graph.nodes.map((n: any, i: number) => ({
          id: String(n.id), type: 'cmdbNode',
          position: {
            x: cx + r * Math.cos((2 * Math.PI * i) / graph.nodes.length - Math.PI / 2) - 70,
            y: cy + r * Math.sin((2 * Math.PI * i) / graph.nodes.length - Math.PI / 2) - 30,
          },
          data: { label: n.name, modelName: n.modelName, status: n.status },
        })),
        edges: graph.edges.map((e: any) => ({
          id: 'e' + e.id, source: String(e.source), target: String(e.target),
        })),
      });
    }).catch(() => message.error('加载失败'))
    .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId]);

  return (
    <div style={{ padding: 24, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ marginBottom: 16 }}>
        <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate('/cmdb/instances')}>返回</Button>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <Title level={4} style={{ margin: 0 }}>关联拓扑图</Title>
          <Space>
            <Select style={{ width: 300 }} placeholder="选择实例" showSearch
              value={selectedId} onChange={setSelectedId}
              filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())}
              options={instances.map((i: any) => ({ value: i.id, label: `${i.name} (${modelMap[i.modelId] || '未知'})` }))}
            />
            <Button icon={<ReloadOutlined />} onClick={() => { if (selectedId) { const s = selectedId; setSelectedId(undefined); setTimeout(() => setSelectedId(s), 50); } }}>刷新</Button>
          </Space>
        </div>
      </div>
      <div style={{ flex: 1, position: 'relative', borderRadius: 8, overflow: 'hidden', background: '#f8fafc' }}>
        {!selectedId ? <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}><Empty description="请选择实例" /></div>
        : loading ? <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>加载中...</div>
        : !graphData ? <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}><Empty description="暂无关联关系" /></div>
        : (
          <div style={{ width: '100%', height: '100%' }}>
            <ReactFlowProvider>
              <ReactFlow
                nodes={graphData.nodes}
                edges={graphData.edges}
                nodeTypes={nodeTypes}
                fitView fitViewOptions={{ padding: 0.3 }}
                style={{ background: '#f8fafc', width: '100%', height: '100%' }}
              />
            </ReactFlowProvider>
          </div>
        )}
      </div>
    </div>
  );
}
