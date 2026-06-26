import { useState, useEffect } from 'react';
import { Card, Button, Tree, Tag, Space, Spin, Typography, Popconfirm, Table } from '../../components/ui/shadcn-compat';
import { PlusOutlined, DeleteOutlined, ReloadOutlined, FolderOutlined } from '../../components/ui/icons';
import { cmdbApi, type BizTopology, type CIInstance } from '../../api/cmdb';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, Select } from '../../components/ui/shadcn-compat';

const { Text } = Typography;
const { TextArea } = Input;

const LEVEL_OPTIONS = [
  { value: 'business', label: '业务' },
  { value: 'app', label: '应用' },
  { value: 'module', label: '模块' },
  { value: 'cluster', label: '集群' },
];

export default function TopologyManage() {
  const [tree, setTree] = useState<BizTopology[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [instances, setInstances] = useState<CIInstance[]>([]);
  const [instLoading, setInstLoading] = useState(false);
  const [models, setModels] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'add' | 'edit'>('add');
  const [parentId, setParentId] = useState<number | null>(null);
  const [editNode, setEditNode] = useState<BizTopology | null>(null);
  const [bindOpen, setBindOpen] = useState(false);
  const [bindInstId, setBindInstId] = useState<number | undefined>(undefined);
  const [allInsts, setAllInsts] = useState<CIInstance[]>([]);
  const [form] = Form.useForm();

  const loadTree = async () => {
    setLoading(true);
    try { const d = await cmdbApi.getTopologyTree(); setTree(Array.isArray(d) ? d : []); }
    catch { setTree([]); }
    finally { setLoading(false); }
  };

  const loadModels = async () => {
    try { const d = await cmdbApi.listModels(); setModels(Array.isArray(d) ? d : []); }
    catch { setModels([]); }
  };

  useEffect(() => { loadTree(); loadModels(); }, []);

  useEffect(() => {
    if (!selectedId) { setInstances([]); return; }
    setInstLoading(true);
    cmdbApi.getTopologyInstances(selectedId)
      .then(d => setInstances(Array.isArray(d) ? d : []))
      .catch(() => setInstances([]))
      .finally(() => setInstLoading(false));
  }, [selectedId]);

  const modelMap: Record<number, string> = {};
  models.forEach(m => { if (m.id) modelMap[m.id] = m.displayName; });

  const findNode = (nodes: BizTopology[], id: number): BizTopology | undefined => {
    for (const n of nodes) {
      if (n.id === id) return n;
      if (n.children) { const f = findNode(n.children, id); if (f) return f; }
    }
    return undefined;
  };
  const selectedNode = selectedId ? findNode(tree, selectedId) : undefined;

  const treeData = (nodes: BizTopology[]): any[] =>
    (nodes || []).map(n => ({
      key: String(n.id),
      title: (
        <span>
          <FolderOutlined style={{ marginRight: 6, color: '#18181b' }} />
          {n.name}
          <Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>
            ({LEVEL_OPTIONS.find(l => l.value === n.level)?.label || n.level})
          </Text>
        </span>
      ),
      children: n.children ? treeData(n.children) : undefined,
    }));

  // CRUD handlers
  const openAdd = (pid?: number) => {
    setModalMode('add');
    setParentId(pid ?? null);
    setEditNode(null);
    form.resetFields();
    form.setFieldsValue({ level: 'module' });
    setModalOpen(true);
  };

  const openEdit = (node: BizTopology) => {
    setModalMode('edit');
    setEditNode(node);
    form.setFieldsValue({ name: node.name, level: node.level, description: node.description });
    setModalOpen(true);
  };

  const handleOk = async () => {
    const vals = await form.validateFields();
    if (modalMode === 'add') {
      try {
        await cmdbApi.createTopologyNode({ ...vals, parentId: parentId ?? null } as any);
        message.success('创建成功');
        setModalOpen(false);
        loadTree();
      } catch (e: any) { message.error(e?.response?.data?.message || '创建失败'); }
    } else if (editNode) {
      try {
        await cmdbApi.updateTopologyNode(editNode.id!, vals);
        message.success('更新成功');
        setModalOpen(false);
        loadTree();
      } catch (e: any) { message.error(e?.response?.data?.message || '更新失败'); }
    }
  };

  const handleDelete = async (id: number) => {
    try { await cmdbApi.deleteTopologyNode(id); message.success('删除成功'); loadTree(); setSelectedId(null); }
    catch (e: any) { message.error(e?.response?.data?.message || '删除失败'); }
  };

  // Bind
  const openBind = async () => {
    try {
      const r = await cmdbApi.listInstances({ page: 1, pageSize: 9999 });
      setAllInsts(Array.isArray(r.list) ? r.list : []);
      setBindInstId(undefined);
      setBindOpen(true);
    } catch { message.error('加载实例列表失败'); }
  };

  const handleBind = async () => {
    if (!bindInstId || !selectedId) return;
    try {
      await cmdbApi.bindInstanceToTopology(bindInstId, selectedId);
      message.success('绑定成功');
      setBindOpen(false);
      // reload instances
      const d = await cmdbApi.getTopologyInstances(selectedId);
      setInstances(Array.isArray(d) ? d : []);
    } catch (e: any) { message.error(e?.response?.data?.message || '绑定失败'); }
  };

  const handleUnbind = async (instId: number) => {
    if (!selectedId) return;
    try {
      await cmdbApi.unbindInstanceFromTopology(instId, selectedId);
      message.success('解绑成功');
      setInstances(prev => prev.filter(i => i.id !== instId));
    } catch (e: any) { message.error(e?.response?.data?.message || '解绑失败'); }
  };

  return (
    <div className="page-shell">
      <div className="flex gap-4 h-[calc(100vh-120px)]">
        {/* Left Panel */}
        <Card
          className="overflow-auto"
          style={{ width: 300, minWidth: 300 }}
          title={
            <div className="flex justify-between items-center">
              <span>业务拓扑</span>
              <Space size="small">
                <Button size="small" icon={<PlusOutlined />} onClick={() => openAdd(undefined)} />
                <Button size="small" icon={<ReloadOutlined />} onClick={loadTree} />
              </Space>
            </div>
          }
        >
          {loading ? <Spin /> : tree.length === 0 ? (
            <div>
              <div className="text-center text-gray-400 py-4">暂无拓扑节点</div>
              <div className="text-center">
                <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => openAdd(undefined)}>
                  创建根节点
                </Button>
              </div>
            </div>
          ) : (
            <Tree
              treeData={treeData(tree)}
              selectedKeys={selectedId ? [String(selectedId)] : []}
              onSelect={(keys) => setSelectedId(keys.length ? Number(keys[0]) : null)}
              defaultExpandAll
              showLine
            />
          )}
        </Card>

        {/* Right Panel */}
        <Card
          className="flex-1 overflow-auto"
          title={selectedNode?.name || '请选择一个拓扑节点'}
          extra={
            selectedNode ? (
              <Space>
                <Tag color="blue">{LEVEL_OPTIONS.find(l => l.value === selectedNode.level)?.label || selectedNode.level}</Tag>
                {selectedNode.description && <Text type="secondary">{selectedNode.description}</Text>}
              </Space>
            ) : null
          }
        >
          {!selectedId ? (
            <div className="text-center text-gray-400 py-8">请在左侧选择节点</div>
          ) : (
            <div>
              <div className="mb-4 flex gap-2">
                <Button size="small" icon={<PlusOutlined />} onClick={() => openAdd(selectedId)}>添加子节点</Button>
                <Button size="small" onClick={() => openEdit(selectedNode!)}>编辑</Button>
                <Popconfirm title="确定删除此节点？" onConfirm={() => handleDelete(selectedId)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
                <Button size="small" type="primary" onClick={openBind}>绑定实例</Button>
              </div>
              {instLoading ? <Spin /> : (
                <Table
                  dataSource={instances}
                  rowKey="id"
                  pagination={{ pageSize: 10, showSizeChanger: true, showTotal: t => `共 ${t} 条` }}
                  columns={[
                    { title: 'ID', dataIndex: 'id', width: 60 },
                    { title: '名称', dataIndex: 'name' },
                    {
                      title: '状态', dataIndex: 'status', width: 100,
                      render: (v: string) => {
                        const colors: Record<string, string> = { normal: 'green', maintenance: 'orange', offline: 'default' };
                        const labels: Record<string, string> = { normal: '正常', maintenance: '维护中', offline: '已下线' };
                        return <Tag color={colors[v] || 'default'}>{labels[v] || v}</Tag>;
                      },
                    },
                    { title: '模型', dataIndex: 'modelId', width: 120, render: (v: number) => modelMap[v] || '-' },
                    {
                      title: '操作', width: 80,
                      render: (_: any, r: CIInstance) => (
                        <Popconfirm title="确定解绑？" onConfirm={() => handleUnbind(r.id!)}>
                          <Button size="small" type="link" danger>解绑</Button>
                        </Popconfirm>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Add/Edit Modal */}
      <Modal
        title={modalMode === 'add' ? '添加拓扑节点' : '编辑拓扑节点'}
        open={modalOpen}
        onOk={handleOk}
        onCancel={() => setModalOpen(false)}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="节点名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input placeholder="如：交易中心" />
          </Form.Item>
          <Form.Item name="level" label="层级" rules={[{ required: true, message: '请选择层级' }]}>
            <Select options={LEVEL_OPTIONS} placeholder="业务/应用/模块/集群" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <TextArea rows={2} placeholder="可选" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Bind Modal */}
      <Modal
        title="绑定实例"
        open={bindOpen}
        onOk={handleBind}
        onCancel={() => setBindOpen(false)}
        okButtonProps={{ disabled: !bindInstId }}
        okText="绑定"
        cancelText="取消"
      >
        <Select
          style={{ width: '100%' }}
          placeholder="搜索并选择实例"
          showSearch
          value={bindInstId}
          onChange={setBindInstId}
          filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())}
          options={allInsts.map(i => ({ value: i.id!, label: `${i.name} (${modelMap[i.modelId] || '未知'})` }))}
        />
      </Modal>
    </div>
  );
}
