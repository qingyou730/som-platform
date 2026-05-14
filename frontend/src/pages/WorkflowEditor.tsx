import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, message, Space, Typography } from 'antd';
import { ArrowLeftOutlined, SaveOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { WorkflowCanvas } from '../WorkflowCanvas/WorkflowCanvas';
import { useWorkflow, useSaveWorkflowCanvas, useUpdateWorkflow } from '../hooks/useWorkflows';
import { useLoadWorkflowToCanvas } from '../hooks/useWorkflows';
import { useWorkflowStore } from '../stores/workflowStore';
import { workflowApi } from '../api/workflow';

const { Title } = Typography;

export default function WorkflowEditorPage() {
  const navigate = useNavigate();
  const params = useParams();
  const id = params.id ? parseInt(params.id, 10) : null;

  const { data: workflow, isLoading, error } = useWorkflow(id);
  const saveCanvasMutation = useSaveWorkflowCanvas();
  const updateMutation = useUpdateWorkflow();
  const loadWorkflowToCanvas = useLoadWorkflowToCanvas();
  const executeMutation = useMutation({
    mutationFn: (workflowId: number) => workflowApi.startExecution(workflowId),
  });

  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);

  useEffect(() => {
    if (workflow) {
      loadWorkflowToCanvas(workflow);
    }
  }, [workflow, loadWorkflowToCanvas]);

  const handleSave = async () => {
    if (!id) return;

    try {
      // Convert ReactFlow nodes to API format
      const apiNodes = nodes.map((node, index) => ({
        id: node.id,
        workflowId: id,
        nodeType: node.type as 'shellScript' | 'httpRequest',
        data: typeof node.data === 'string' ? node.data : JSON.stringify(node.data),
        positionX: node.position.x,
        positionY: node.position.y,
        orderIndex: index,
      }));

      // Convert ReactFlow edges to API format
      const apiEdges = edges.map((edge) => ({
        id: edge.id,
        workflowId: id,
        sourceNodeId: edge.source,
        targetNodeId: edge.target,
        edgeType: edge.type || 'smoothstep',
        animated: edge.animated,
      }));

      await saveCanvasMutation.mutateAsync({ id, nodes: apiNodes, edges: apiEdges });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    }
  };

  const handleExecute = async () => {
    if (!id) return;
    try {
      const { executionId } = await executeMutation.mutateAsync(id);
      message.success('工作流已启动');
      navigate(`/workflows/${id}/executions/${executionId}`);
    } catch {
      message.error('启动执行失败');
    }
  };

  if (error) {
    return (
      <div style={{ padding: 24 }}>
        <message.error>加载工作流失败</message.error>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div
        style={{
          padding: '12px 24px',
          borderBottom: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#fff',
        }}
      >
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/workflows')}>
            返回
          </Button>
          <Title level={4} style={{ margin: 0 }}>
            {workflow?.name || '加载中...'}
          </Title>
        </Space>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          onClick={handleSave}
          loading={saveCanvasMutation.isPending}
        >
          保存
        </Button>
        <Button
          type="primary"
          icon={<PlayCircleOutlined />}
          onClick={handleExecute}
          loading={executeMutation.isPending}
        >
          执行
        </Button>
      </div>
      <div style={{ flex: 1 }}>
        <WorkflowCanvas />
      </div>
    </div>
  );
}
