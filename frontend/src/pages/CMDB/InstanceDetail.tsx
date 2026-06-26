import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Spin, Tag, Table, Button, Space, Typography, Divider, Empty, Popconfirm } from '../../components/ui/shadcn-compat';
import { ArrowLeftOutlined, EditOutlined, DeleteOutlined, ReloadOutlined, LinkOutlined } from '../../components/ui/icons';
import { cmdbApi } from '../../api/cmdb';
import type { CIInstance, CIAttribute, CIRelation, CIRelationType } from '../../api/cmdb';
import DynamicFieldRenderer from '../../components/cmdb/DynamicFieldRenderer';
import { notify as message } from '../../lib/notify';
import { Card, Descriptions, Modal, Form, Input, Select } from '../../components/ui/shadcn-compat';

const { Title, Text } = Typography;

const STATUS_MAP: Record<string, { color: string; label: string }> = {
  normal: { color: 'green', label: '正常' },
  maintenance: { color: 'orange', label: '维护中' },
  offline: { color: 'default', label: '已下线' },
  unknown: { color: 'default', label: '未知' },
};

export default function InstanceDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [instance, setInstance] = useState<CIInstance | null>(null);
  const [relations, setRelations] = useState<CIRelation[]>([]);
  const [attributes, setAttributes] = useState<CIAttribute[]>([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm] = Form.useForm();

  // Relation management state
  const [relationTypes, setRelationTypes] = useState<CIRelationType[]>([]);
  const [allInstances, setAllInstances] = useState<CIInstance[]>([]);
  const [allModels, setAllModels] = useState<any[]>([]);
  const [relModalOpen, setRelModalOpen] = useState(false);
  const [relForm] = Form.useForm();

  const load = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { instance: inst, relations: rels } = await cmdbApi.getInstance(parseInt(id));
      setInstance(inst);
      setRelations(rels || []);
      const attrs = await cmdbApi.listAttributes(inst.modelId);
      setAttributes(attrs);

      // Load relation data
      const [rts, allInsts, models] = await Promise.all([
        cmdbApi.listRelationTypes(),
        cmdbApi.listInstances({ page: 1, pageSize: 9999 }),
        cmdbApi.listModels(),
      ]);
      setRelationTypes(rts || []);
      setAllInstances(allInsts.list || []);
      setAllModels(models || []);
    } catch {
      message.error('加载实例详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const handleEdit = () => {
    if (!instance) return;
    editForm.setFieldsValue({
      name: instance.name,
      status: instance.status,
      belongsTo: instance.belongsTo,
      ...(instance.attrs || {}),
    });
    setEditOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = editForm.getFieldsValue();
      const attrs: Record<string, any> = {};
      const baseFields = ['name', 'status', 'belongsTo'];
      for (const attr of attributes) {
        if (!baseFields.includes(attr.name)) {
          attrs[attr.name] = values[attr.name];
        }
      }
      await cmdbApi.updateInstance(parseInt(id!), {
        name: values.name, status: values.status,
        belongsTo: values.belongsTo || '', attrs,
      });
      message.success('更新成功');
      setEditOpen(false);
      load();
    } catch (err: any) {
      message.error(err?.response?.data?.message || '更新失败');
    }
  };

  const handleDelete = async () => {
    try {
      await cmdbApi.deleteInstance(parseInt(id!));
      message.success('删除成功');
      navigate('/cmdb/instances');
    } catch (err: any) {
      message.error(err?.response?.data?.message || '删除失败');
    }
  };

  const modelMap: Record<number, string> = {};
  allModels.forEach(m => { if (m.id) modelMap[m.id] = m.displayName; });

  const instMap: Record<number, string> = {};
  allInstances.forEach(i => { if (i.id) instMap[i.id] = `${i.name} (${modelMap[i.modelId] || '未知'})`; });

  const relTypeMap: Record<number, string> = {};
  relationTypes.forEach(rt => { if (rt.id) relTypeMap[rt.id] = rt.displayName; });

  // Relation CRUD
  const openRelModal = () => {
    relForm.resetFields();
    relForm.setFieldsValue({ direction: 'directed' });
    setRelModalOpen(true);
  };

  const handleRelCreate = async () => {
    try {
      const vals = await relForm.validateFields();
      await cmdbApi.createRelation({
        relationTypeId: vals.relationTypeId,
        srcInstanceId: parseInt(id!),
        dstInstanceId: vals.dstInstanceId,
        direction: vals.direction,
      });
      message.success('关联创建成功');
      setRelModalOpen(false);
      load();
    } catch (err: any) {
      message.error(err?.response?.data?.message || '创建关联失败');
    }
  };

  const handleRelDelete = async (relId: number) => {
    try {
      await cmdbApi.deleteRelation(relId);
      message.success('关联已删除');
      load();
    } catch { message.error('删除失败'); }
  };

  if (loading) {
    return <div className="flex justify-center items-center h-64"><Spin size="large" /></div>;
  }

  if (!instance) {
    return (
      <div className="p-6">
        <Empty description="实例不存在" />
        <Button type="link" onClick={() => navigate('/cmdb/instances')}>返回列表</Button>
      </div>
    );
  }

  return (
    <div className="page-shell">
      {/* Header */}
      <div className="mb-4">
        <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate('/cmdb/instances')} className="mb-2">
          返回实例列表
        </Button>
        <div className="flex justify-between items-center">
          <div>
            <Title level={4} className="!mb-1">{instance.name}</Title>
            <Text type="secondary">ID: {instance.id}</Text>
          </div>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
            <Button type="primary" icon={<EditOutlined />} onClick={handleEdit}>编辑</Button>
            <Popconfirm title="确定删除此实例？" onConfirm={handleDelete}>
              <Button danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          </Space>
        </div>
      </div>

      {/* Basic Info */}
      <Card title="基本信息" className="mb-4">
        <Descriptions column={2}>
          <Descriptions.Item label="名称">{instance.name}</Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={STATUS_MAP[instance.status || 'unknown']?.color}>
              {STATUS_MAP[instance.status || 'unknown']?.label}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="业务线">{instance.belongsTo || '-'}</Descriptions.Item>
          <Descriptions.Item label="创建者">{instance.creator || '-'}</Descriptions.Item>
          <Descriptions.Item label="创建时间">{instance.createdAt ? new Date(instance.createdAt).toLocaleString() : '-'}</Descriptions.Item>
          <Descriptions.Item label="更新时间">{instance.updatedAt ? new Date(instance.updatedAt).toLocaleString() : '-'}</Descriptions.Item>
        </Descriptions>
      </Card>

      {/* Dynamic Attributes */}
      {attributes.length > 0 && (
        <Card title="属性" className="mb-4">
          <Descriptions column={2}>
            {attributes.filter(a => !a.isSystem).map(attr => (
              <Descriptions.Item label={attr.displayName} key={attr.name}>
                {instance.attrs?.[attr.name] !== undefined && instance.attrs?.[attr.name] !== null
                  ? String(instance.attrs[attr.name]) : '-'}
              </Descriptions.Item>
            ))}
          </Descriptions>
        </Card>
      )}

      {/* Tags */}
      {instance.labels && Object.keys(instance.labels).length > 0 && (
        <Card title="标签" className="mb-4">
          <Space wrap>
            {Object.entries(instance.labels).map(([k, v]) => (
              <Tag key={k}>{k}: {v}</Tag>
            ))}
          </Space>
        </Card>
      )}

      {/* Relations */}
      <Card
        title={`关联关系 (${relations.length})`}
        className="mb-4"
        extra={
          <Button size="small" type="primary" icon={<LinkOutlined />} onClick={openRelModal}>
            新建关联
          </Button>
        }
      >
        {relations.length === 0 ? (
          <Text type="secondary">暂无关联，点击"新建关联"创建依赖关系</Text>
        ) : (
          <Table
            dataSource={relations}
            rowKey="id"
            pagination={false}
            size="small"
            columns={[
              {
                title: '类型', width: 120,
                render: (_: any, r: CIRelation) => (
                  <Tag color="blue">{relTypeMap[r.relationTypeId] || `类型#${r.relationTypeId}`}</Tag>
                ),
              },
              {
                title: '源实例', width: 200,
                render: (_: any, r: CIRelation) => (
                  r.srcInstanceId === instance.id
                    ? <Text strong>{instance.name}（当前）</Text>
                    : <Text>{instMap[r.srcInstanceId] || `实例#${r.srcInstanceId}`}</Text>
                ),
              },
              {
                title: '→', width: 40,
                render: (_: any, r: CIRelation) => (
                  <Text type="secondary">{
                    r.direction === 'bidirectional' ? '↔' : '→'
                  }</Text>
                ),
              },
              {
                title: '目标实例', width: 200,
                render: (_: any, r: CIRelation) => (
                  r.dstInstanceId === instance.id
                    ? <Text strong>{instance.name}（当前）</Text>
                    : <Text>{instMap[r.dstInstanceId] || `实例#${r.dstInstanceId}`}</Text>
                ),
              },
              {
                title: '创建时间', width: 160,
                render: (_: any, r: CIRelation) => r.createdAt ? new Date(r.createdAt).toLocaleString() : '-',
              },
              {
                title: '操作', width: 80,
                render: (_: any, r: CIRelation) => (
                  <Popconfirm title="确定删除此关联？" onConfirm={() => handleRelDelete(r.id!)}>
                    <Button size="small" type="link" danger>删除</Button>
                  </Popconfirm>
                ),
              },
            ]}
          />
        )}
      </Card>

      {/* Edit Modal */}
      <Modal title="编辑实例" open={editOpen} onCancel={() => setEditOpen(false)} onOk={handleSave} width={640}>
        <Form form={editForm} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '请输入名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Select>
              <Select.Option value="normal">正常</Select.Option>
              <Select.Option value="maintenance">维护中</Select.Option>
              <Select.Option value="offline">已下线</Select.Option>
              <Select.Option value="unknown">未知</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="belongsTo" label="业务线">
            <Input placeholder="所属业务线" />
          </Form.Item>
          <Divider>动态属性</Divider>
          {attributes.filter(a => !a.isSystem).map(attr => (
            <Form.Item key={attr.name} name={attr.name} label={attr.displayName}
              rules={attr.isRequired ? [{ required: true, message: `请输入${attr.displayName}` }] : []}
            >
              <DynamicFieldRenderer attribute={attr} />
            </Form.Item>
          ))}
        </Form>
      </Modal>

      {/* Create Relation Modal */}
      <Modal
        title="新建关联关系"
        open={relModalOpen}
        onOk={handleRelCreate}
        onCancel={() => setRelModalOpen(false)}
        okText="创建"
        cancelText="取消"
      >
        <Form form={relForm} layout="vertical">
          <Form.Item label="当前实例">
            <Input value={instance.name} disabled />
          </Form.Item>
          <Form.Item name="relationTypeId" label="关联类型" rules={[{ required: true, message: '请选择类型' }]}>
            <Select placeholder="选择关系类型" options={relationTypes.map(rt => ({
              value: rt.id, label: rt.displayName,
            }))} />
          </Form.Item>
          <Form.Item name="direction" label="方向" rules={[{ required: true }]}>
            <Select options={[
              { value: 'directed', label: '有向（当前 → 目标）' },
              { value: 'bidirectional', label: '双向' },
            ]} />
          </Form.Item>
          <Form.Item name="dstInstanceId" label="目标实例" rules={[{ required: true, message: '请选择目标实例' }]}>
            <Select
              showSearch
              placeholder="搜索并选择实例"
              filterOption={(input, option) => (option?.label as string || '').toLowerCase().includes(input.toLowerCase())}
              options={allInstances
                .filter(i => i.id !== instance.id)
                .map(i => ({ value: i.id!, label: `${i.name} (${modelMap[i.modelId] || '未知模型'})` }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
