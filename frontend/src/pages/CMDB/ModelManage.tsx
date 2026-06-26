import { useState, useEffect } from 'react';
import { Table, Button, Tag, Popconfirm, Space } from '../../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '../../components/ui/icons';
import { cmdbApi, type CIModel, type CIAttribute } from '../../api/cmdb';
import DynamicFieldRenderer from '../../components/cmdb/DynamicFieldRenderer';
import { notify as message } from '../../lib/notify';
import { Modal, Form } from '../../components/ui/shadcn-compat';

/** 将模型字段模拟为 CIAttribute，以便用 DynamicFieldRenderer 渲染 */
const modelFieldDefs: CIAttribute[] = [
  {
    id: 0,
    modelId: 0,
    name: 'name',
    displayName: '名称',
    fieldType: 'string',
    isRequired: true,
    isSystem: true,
  },
  {
    id: 0,
    modelId: 0,
    name: 'displayName',
    displayName: '展示名',
    fieldType: 'string',
    isRequired: true,
    isSystem: true,
  },
  {
    id: 0,
    modelId: 0,
    name: 'description',
    displayName: '描述',
    fieldType: 'textarea',
    isRequired: false,
    isSystem: true,
  },
];

export default function ModelManage() {
  const [models, setModels] = useState<CIModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<CIModel | null>(null);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  // ---------- 数据加载 ----------
  const loadModels = async () => {
    setLoading(true);
    try {
      const data = await cmdbApi.listModels();
      setModels(data);
    } catch {
      message.error('加载模型列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadModels();
  }, []);

  // ---------- 打开 Modal（创建 / 编辑） ----------
  const openCreateModal = () => {
    setEditingModel(null);
    form.resetFields();
    setModalOpen(true);
  };

  const openEditModal = (record: CIModel) => {
    setEditingModel(record);
    form.setFieldsValue({
      name: record.name,
      displayName: record.displayName,
      description: record.description,
    });
    setModalOpen(true);
  };

  // ---------- 提交 ----------
  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      if (editingModel) {
        await cmdbApi.updateModel(editingModel.id!, values);
        message.success('模型更新成功');
      } else {
        await cmdbApi.createModel(values);
        message.success('模型创建成功');
      }

      setModalOpen(false);
      loadModels();
    } catch (err: any) {
      if (err?.errorFields) return;
      message.error(editingModel ? '模型更新失败' : '模型创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- 删除 ----------
  const handleDelete = async (record: CIModel) => {
    try {
      await cmdbApi.deleteModel(record.id!);
      message.success('模型已删除');
      loadModels();
    } catch {
      message.error('删除模型失败');
    }
  };

  // ---------- 用 DynamicFieldRenderer 渲染表单字段 ----------
  const renderField = (attr: CIAttribute) => {
    const { name: fieldName, isRequired } = attr;

    let rules: any[] = [];
    if (isRequired) {
      rules.push({ required: true, message: `请输入${attr.displayName}` });
    }
    if (fieldName === 'name') {
      rules.push({
        pattern: /^[a-zA-Z_][a-zA-Z0-9_]*$/,
        message: '名称须以字母或下划线开头，仅支持字母、数字、下划线',
      });
    }

    return (
      <Form.Item
        key={fieldName}
        label={attr.displayName}
        name={fieldName}
        rules={rules}
      >
        <DynamicFieldRenderer
          attribute={attr}
          disabled={fieldName === 'name' && !!editingModel}
          placeholder={`请输入${attr.displayName}`}
        />
      </Form.Item>
    );
  };

  // ---------- 表格列定义 ----------
  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 180,
    },
    {
      title: '展示名',
      dataIndex: 'displayName',
      key: 'displayName',
      width: 180,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '是否内置',
      dataIndex: 'isBuiltin',
      key: 'isBuiltin',
      width: 100,
      render: (isBuiltin: boolean | undefined) =>
        isBuiltin ? (
          <Tag color="blue">内置</Tag>
        ) : (
          <Tag color="default">自定义</Tag>
        ),
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
      render: (_: any, record: CIModel) => (
        <Space>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            onClick={() => openEditModal(record)}
          >
            编辑
          </Button>
          {record.isBuiltin ? (
            <Button type="link" size="small" disabled>
              删除
            </Button>
          ) : (
            <Popconfirm
              title="确认删除"
              description={`确定要删除模型「${record.displayName}」吗？`}
              onConfirm={() => handleDelete(record)}
              okText="确认"
              cancelText="取消"
            >
              <Button
                type="link"
                size="small"
                danger
                icon={<DeleteOutlined />}
              >
                删除
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div className="page-shell">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">模型管理</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
          新建模型
        </Button>
      </div>

      <div className="flow-surface p-4">
        <Table
          rowKey={(record) => record.id!}
          dataSource={models}
          columns={columns}
          loading={loading}
          pagination={false}
        />
      </div>

      {/* 创建 / 编辑 Modal：使用 DynamicFieldRenderer 渲染字段 */}
      <Modal
        title={editingModel ? '编辑模型' : '新建模型'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        confirmLoading={submitting}
        destroyOnClose
        okText="保存"
        cancelText="取消"
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 16 }}
          initialValues={{ name: '', displayName: '', description: '' }}
        >
          {modelFieldDefs.map(renderField)}
        </Form>
      </Modal>
    </div>
  );
}
