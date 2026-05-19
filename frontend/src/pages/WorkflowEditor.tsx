import { useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button, message, Space, Typography, Spin } from 'antd';
import { ArrowLeftOutlined, SaveOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { WorkflowCanvas } from './WorkflowCanvas/WorkflowCanvas';
import { useWorkflow, useSaveWorkflowCanvas } from '../hooks/useWorkflows';
import { workflowApi } from '../api/workflow';

const { Title } = Typography;

export default function WorkflowEditorPage() {
  const navigate = useNavigate();
  const params = useParams();
  const id = params.id ? parseInt(params.id, 10) : null;
  const canvasRef = useRef<{ getCanvasData: () => { nodes: any[]; edges: any[] } }>(null);

  const { data: workflow, error, isLoading } = useWorkflow(id);
  const saveCanvasMutation = useSaveWorkflowCanvas();

  const executeMutation = useMutation({
    mutationFn: (workflowId: number) => workflowApi.startExecution(workflowId),
  });

  const handleSave = useCallback(async () => {
    if (!id) return;

    try {
      // Wait for React to finish state updates after user interaction
      await new Promise(resolve => setTimeout(resolve, 50));

      const canvasData = canvasRef.current?.getCanvasData();
      if (!canvasData) {
        message.error('无法获取画布数据');
        return;
      }

      const { nodes, edges } = canvasData;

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
  }, [id, saveCanvasMutation]);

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
        <Typography.Text type="danger">加载工作流失败</Typography.Text>
      </div>
    );
  }

  if (isLoading || !workflow) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <Spin size="large" tip="加载工作流中..." />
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
        <Space>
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
        </Space>
      </div>
      <div style={{ flex: 1 }}>
        <WorkflowCanvas
          ref={canvasRef}
          initialNodes={(workflow?.nodes || []).map(n => ({
            id: String(n.id),
            type: n.nodeType as 'shellScript' | 'httpRequest',
            position: { x: n.positionX, y: n.positionY },
            data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
          }))}
          initialEdges={(workflow?.edges || []).map(e => ({
            id: String(e.id),
            source: String(e.sourceNodeId),
            target: String(e.targetNodeId),
            type: e.edgeType || 'smoothstep',
            animated: e.animated,
          }))}
        />
      </div>
    </div>
  );
}
