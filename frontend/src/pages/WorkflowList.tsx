import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Table, Button, Tag, Card } from '../components/ui/shadcn-compat';
import type { TableColumnsType } from '../components/ui/shadcn-compat';
import { PlusOutlined, EditOutlined } from '../components/ui/icons';
import { useWorkflows, useCreateWorkflow } from '../hooks/useWorkflows';
import { workflowApi } from '../api/workflow';
import type { WorkflowListItem, WorkflowStatus } from '../types/workflow';
import { notify as message } from '../lib/notify';
import { Modal, Form, Input } from '../components/ui/shadcn-compat';

const statusColors: Record<WorkflowStatus, string> = {
  draft: 'default',
  running: 'processing',
  completed: 'success',
  failed: 'error',
};

export default function WorkflowListPage() {
  const navigate = useNavigate();
  const [modalVisible, setModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [messageApi, contextHolder] = message.useMessage();

  const { workflows = [], isLoading } = useWorkflows();
  const createMutation = useCreateWorkflow();

  const handleCreate = async () => {
    try {
      const values = await form.validateFields();
      const result = await createMutation.mutateAsync(values);
      setModalVisible(false);
      form.resetFields();
      messageApi.success('工作流创建成功');
      navigate(`/workflows/${result.id}`);
    } catch (err) {
      if (err instanceof Error) {
        messageApi.error(err.message);
      }
    }
  };

  const handleEditWithExecution = async (workflowId: number) => {
    try {
      // 获取最新执行记录
      const response = await workflowApi.listExecutions(workflowId);
      const executions = response?.list || [];
      if (executions.length > 0) {
        // 使用最新执行 ID 跳转
        navigate(`/workflows/${workflowId}?executionId=${executions[0].id}`);
      } else {
        // 没有执行记录，普通编辑
        navigate(`/workflows/${workflowId}`);
      }
    } catch {
      // 出错时普通编辑
      navigate(`/workflows/${workflowId}`);
    }
  };

  const columns: TableColumnsType<WorkflowListItem> = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      width: 200,
    },
    {
      title: '描述',
      dataIndex: 'description',
      key: 'description',
      ellipsis: true,
    },
    {
      title: '审批',
      dataIndex: 'requiresApproval',
      key: 'requiresApproval',
      width: 80,
      render: (requiresApproval: boolean) =>
        requiresApproval ? <Tag color="orange">需审批</Tag> : null,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: WorkflowStatus) => (
        <Tag color={statusColors[status]}>{status}</Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (createdAt: string) => new Date(createdAt).toLocaleString(),
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      key: 'updatedAt',
      width: 180,
      render: (updatedAt: string) => new Date(updatedAt).toLocaleString(),
    },
    {
      title: '操作',
      key: 'actions',
      width: 120,
      render: (_: unknown, record: WorkflowListItem) => (
        <Button
          type="link"
          icon={<EditOutlined />}
          onClick={() => handleEditWithExecution(record.id)}
        >
          编辑
        </Button>
      ),
    },
  ];

  return (
    <div className="page-shell">
      {contextHolder}
      <div className="page-header">
        <div>
          <h1 className="page-title">工作流列表</h1>
          <p className="page-subtitle">编排脚本、HTTP 请求、条件分支和人工审批，沉淀可复用的运维流程。</p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalVisible(true)}>
          创建工作流
        </Button>
      </div>

      <Card>
        <Table
          columns={columns}
          dataSource={workflows}
          loading={isLoading}
          rowKey="id"
          pagination={{ pageSize: 10 }}
        />
      </Card>

      <Modal
        title="创建工作流"
        open={modalVisible}
        onOk={handleCreate}
        onCancel={() => {
          setModalVisible(false);
          form.resetFields();
        }}
        okText="创建"
        cancelText="取消"
        confirmLoading={createMutation.isPending}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '请输入工作流名称' }]}
          >
            <Input placeholder="请输入工作流名称" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea placeholder="请输入工作流描述（可选）" rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
