import { useState } from 'react';
import { Table, Tag, Button, Space, Modal, Form, Input, Popconfirm, message } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { useTags } from '../hooks/useAssets';

const PRESET_COLORS = ['#1890ff', '#52c41a', '#faad14', '#f5222d', '#722ed1', '#13c2c2'];

export function TagManager() {
  const { tags, isLoading, create, delete: deleteTag, isCreating } = useTags();
  const [formVisible, setFormVisible] = useState(false);
  const [form] = Form.useForm();

  const handleCreate = () => {
    form.validateFields().then((values) => {
      create(values, {
        onSuccess: () => {
          message.success('标签创建成功');
          setFormVisible(false);
          form.resetFields();
        },
      });
    });
  };

  const handleDelete = (id: number) => {
    deleteTag(id, {
      onSuccess: () => message.success('标签删除成功'),
    });
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record: { color: string }) => (
        <Tag color={record.color}>{name}</Tag>
      ),
    },
    {
      title: '颜色',
      dataIndex: 'color',
      key: 'color',
      render: (color: string) => (
        <div
          style={{
            width: 24,
            height: 24,
            borderRadius: 4,
            backgroundColor: color,
            border: '1px solid #d9d9d9',
          }}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: unknown, record: { id: number }) => (
        <Popconfirm
          title="确认删除此标签？"
          onConfirm={() => handleDelete(record.id)}
          okText="确认"
          cancelText="取消"
        >
          <Button size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  return (
    <>
      <div className="mb-4">
        <Button type="primary" onClick={() => setFormVisible(true)}>
          新增标签
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={tags}
        loading={isLoading}
        rowKey="id"
        pagination={false}
      />

      <Modal
        title="新增标签"
        open={formVisible}
        onOk={handleCreate}
        onCancel={() => {
          form.resetFields();
          setFormVisible(false);
        }}
        confirmLoading={isCreating}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input placeholder="请输入标签名称" />
          </Form.Item>
          <Form.Item name="color" label="颜色" rules={[{ required: true }]}>
            <Space>
              {PRESET_COLORS.map((color) => (
                <div
                  key={color}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 4,
                    backgroundColor: color,
                    cursor: 'pointer',
                    border: form.getFieldValue('color') === color ? '2px solid #000' : '1px solid #d9d9d9',
                  }}
                  onClick={() => form.setFieldValue('color', color)}
                />
              ))}
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}