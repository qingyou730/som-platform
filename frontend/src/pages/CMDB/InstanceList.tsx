import React, { useState, useCallback } from 'react';
import { Table, Button, Tag, Pagination, Space, Spin, Typography } from '../../components/ui/shadcn-compat';
import { PlusOutlined, ReloadOutlined } from '../../components/ui/icons';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { cmdbApi, type CIModel, type CIInstance } from '../../api/cmdb';
import DynamicFieldRenderer from '../../components/cmdb/DynamicFieldRenderer';
import { notify as message } from '../../lib/notify';
import { Select, Input, Modal, Form } from '../../components/ui/shadcn-compat';

const { Title } = Typography;

const STATUS_COLORS: Record<string, string> = {
  normal: 'green',
  maintenance: 'orange',
  offline: 'default',
  unknown: 'default',
};

const STATUS_LABELS: Record<string, string> = {
  normal: '正常',
  maintenance: '维护中',
  offline: '已下线',
  unknown: '未知',
};

const InstanceList: React.FC = () => {
  const navigate = useNavigate();

  // ---- State ----
  const [selectedModelId, setSelectedModelId] = useState<number | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm] = Form.useForm();

  // ---- Queries ----
  const {
    data: models = [],
    isLoading: modelsLoading,
  } = useQuery({
    queryKey: ['cmdb-models'],
    queryFn: cmdbApi.listModels,
  });

  const {
    data: instancesData,
    isLoading: instancesLoading,
    isFetching: instancesFetching,
    refetch: refetchInstances,
  } = useQuery({
    queryKey: ['cmdb-instances', selectedModelId, searchText, page, pageSize],
    queryFn: () =>
      cmdbApi.listInstances({
        model: selectedModelId,
        q: searchText || undefined,
        page,
        pageSize,
      }),
    enabled: !!selectedModelId,
  });

  const {
    data: attributes = [],
    isLoading: attributesLoading,
  } = useQuery({
    queryKey: ['cmdb-attributes', selectedModelId],
    queryFn: () => cmdbApi.listAttributes(selectedModelId!),
    enabled: createModalOpen && !!selectedModelId,
  });

  // ---- Handlers ----
  const handleModelChange = useCallback((value: number) => {
    setSelectedModelId(value);
    setPage(1);
    setSearchText('');
  }, []);

  const handleSearch = useCallback((value: string) => {
    setSearchText(value);
    setPage(1);
  }, []);

  const handleCreate = useCallback(async () => {
    try {
      const values = await createForm.validateFields();
      await cmdbApi.createInstance({
        modelId: selectedModelId,
        name: values.name,
        status: values.status ?? 'normal',
        belongsTo: values.belongsTo,
        attrs: values.attrs ?? {},
      });
      message.success('实例创建成功');
      setCreateModalOpen(false);
      createForm.resetFields();
      refetchInstances();
    } catch (err: any) {
      if (err?.errorFields) return; // form validation error
      message.error(err?.response?.data?.message || '创建失败');
    }
  }, [createForm, selectedModelId, refetchInstances]);

  const handleCreateCancel = useCallback(() => {
    setCreateModalOpen(false);
    createForm.resetFields();
  }, [createForm]);

  // ---- Table columns ----
  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 80,
    },
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={STATUS_COLORS[status] || 'default'}>
          {STATUS_LABELS[status] || status || '未知'}
        </Tag>
      ),
    },
    {
      title: '业务线',
      dataIndex: 'belongsTo',
      key: 'belongsTo',
      width: 150,
      ellipsis: true,
      render: (val: string) => val || '-',
    },
    {
      title: '所属模型',
      key: 'modelName',
      width: 150,
      ellipsis: true,
      render: (_: any, record: CIInstance) => {
        const model = models.find((m) => m.id === record.modelId);
        return model?.displayName || model?.name || `模型#${record.modelId}`;
      },
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 180,
      render: (val: string) => (val ? new Date(val).toLocaleString() : '-'),
    },
  ];

  const selectedModel = models.find((m) => m.id === selectedModelId);

  // ---- Render ----
  return (
    <div style={{ padding: 24 }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}
      >
        <Title level={4} style={{ margin: 0 }}>
          CMDB 实例列表
        </Title>
        <Space>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateModalOpen(true)}
            disabled={!selectedModelId}
          >
            创建实例
          </Button>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => refetchInstances()}
          >
            刷新
          </Button>
        </Space>
      </div>

      {/* Model Selector + Search */}
      <div
        style={{
          display: 'flex',
          gap: 16,
          marginBottom: 16,
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ whiteSpace: 'nowrap' }}>选择模型：</span>
          <Select
            placeholder="请选择模型"
            loading={modelsLoading}
            value={selectedModelId}
            onChange={handleModelChange}
            style={{ width: 280 }}
            allowClear
            showSearch
            optionFilterProp="label"
            options={models.map((m: CIModel) => ({
              value: m.id!,
              label: `${m.displayName || m.name}`,
            }))}
          />
        </div>
        <Input.Search
          placeholder="按名称搜索实例"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onSearch={handleSearch}
          onPressEnter={() => handleSearch(searchText)}
          allowClear
          style={{ width: 280 }}
        />
      </div>

      {/* Table */}
      <Spin spinning={instancesLoading && instancesFetching}>
        <Table
          dataSource={instancesData?.list ?? []}
          columns={columns}
          rowKey="id"
          loading={instancesLoading}
          pagination={false}
          onRow={(record) => ({
            onClick: () => navigate(`/cmdb/instances/${record.id}`),
            style: { cursor: 'pointer' },
          })}
          locale={{
            emptyText: selectedModelId
              ? '暂无实例数据'
              : '请先选择模型',
          }}
        />
        {/* Manual Pagination */}
        {instancesData && instancesData.total > 0 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              marginTop: 16,
            }}
          >
            <Pagination
              current={page}
              pageSize={pageSize}
              total={instancesData.total}
              showSizeChanger
              showTotal={(total) => `共 ${total} 条`}
              onChange={(p, ps) => {
                setPage(p);
                setPageSize(ps);
              }}
            />
          </div>
        )}
      </Spin>

      {/* Create Instance Modal */}
      <Modal
        title={`创建实例 - ${selectedModel?.displayName || selectedModel?.name || ''}`}
        open={createModalOpen}
        onOk={handleCreate}
        onCancel={handleCreateCancel}
        okText="创建"
        cancelText="取消"
        width={640}
        confirmLoading={attributesLoading}
      >
        <Spin spinning={attributesLoading}>
          <Form
            form={createForm}
            layout="vertical"
            style={{ marginTop: 16 }}
          >
            {/* Name field (always required) */}
            <Form.Item
              name="name"
              label="名称"
              rules={[{ required: true, message: '请输入实例名称' }]}
            >
              <Input placeholder="请输入实例名称" />
            </Form.Item>

            {/* Status field */}
            <Form.Item name="status" label="状态" initialValue="normal">
              <Select placeholder="请选择状态">
                <Select.Option value="normal">正常</Select.Option>
                <Select.Option value="maintenance">维护中</Select.Option>
                <Select.Option value="offline">已下线</Select.Option>
                <Select.Option value="unknown">未知</Select.Option>
              </Select>
            </Form.Item>

            {/* BelongsTo field */}
            <Form.Item name="belongsTo" label="业务线">
              <Input placeholder="请输入业务线" />
            </Form.Item>

            {/* Dynamic attributes from model */}
            {attributes
              .filter((attr) => !attr.isSystem)
              .map((attr) => (
                <Form.Item
                  key={attr.id || attr.name}
                  name={['attrs', attr.name]}
                  label={attr.displayName || attr.name}
                  rules={
                    attr.isRequired
                      ? [{ required: true, message: `请输入${attr.displayName || attr.name}` }]
                      : undefined
                  }
                >
                  <DynamicFieldRenderer attribute={attr} />
                </Form.Item>
              ))}
          </Form>
        </Spin>
      </Modal>
    </div>
  );
};

export default InstanceList;
