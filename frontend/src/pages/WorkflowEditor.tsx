import { useRef, useCallback, useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, message, Space, Typography, Spin } from 'antd';
import { ArrowLeftOutlined, SaveOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { WorkflowCanvas } from './WorkflowCanvas/WorkflowCanvas';
import { useWorkflow, useSaveWorkflowCanvas } from '../hooks/useWorkflows';
import { workflowApi } from '../api/workflow';
import { NodeLogsViewer } from '../components/workflow/NodeLogsViewer';
import type { WorkflowNodeExecution, WorkflowNode, WorkflowEdge } from '../types/workflow';

const { Title } = Typography;

export default function WorkflowEditorPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const id = params.id ? parseInt(params.id, 10) : null;
  const executionIdParam = searchParams.get('executionId');
  const executionId = executionIdParam ? parseInt(executionIdParam, 10) : undefined;
  const canvasRef = useRef<{ getCanvasData: () => { nodes: any[]; edges: any[] } }>(null);

  const { data: workflow, error, isLoading } = useWorkflow(id);
  const saveCanvasMutation = useSaveWorkflowCanvas();

  // Fetch node executions if executionId is provided
  const { data: nodeExecutions } = useQuery({
    queryKey: ['workflow-executions', executionId, 'nodes'],
    queryFn: async () => {
      const result = await workflowApi.getNodeExecutions(executionId!);
      return result || { list: [] };
    },
    enabled: !!executionId,
  });

  // State for node logs viewer
  const [logsDrawerOpen, setLogsDrawerOpen] = useState(false);
  const [selectedNodeIdForLogs, setSelectedNodeIdForLogs] = useState<number | null>(null);

  // Update nodes with execution status
  const [nodesWithStatus, setNodesWithStatus] = useState<WorkflowNode[] | null>(null);

  useEffect(() => {
    if (workflow?.nodes && nodeExecutions?.list) {
      const statusMap = new Map<number, WorkflowNodeExecution>();
      nodeExecutions.list.forEach((ne: WorkflowNodeExecution) => statusMap.set(ne.nodeId, ne));

      const updatedNodes = workflow.nodes.map((n: WorkflowNode) => {
        const nodeIdNum = parseInt(String(n.id), 10);
        const nodeExec = statusMap.get(nodeIdNum);
        return {
          ...n,
          data: {
            ...(typeof n.data === 'string' ? JSON.parse(n.data) : n.data),
            // 如果有executionId但节点没有执行记录，显示pending状态
            executionStatus: nodeExec?.status ?? (executionId ? 'pending' : undefined),
          },
        };
      });
      setNodesWithStatus(updatedNodes);
    } else if (workflow?.nodes) {
      setNodesWithStatus(workflow.nodes);
    }
  }, [workflow, nodeExecutions, executionId]);

  const handleViewNodeLogs = useCallback((nodeId: string) => {
    setSelectedNodeIdForLogs(parseInt(nodeId, 10));
    setLogsDrawerOpen(true);
  }, []);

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
      // Strip executionStatus since it's runtime state, not workflow definition
      const apiNodes = nodes.map((node, index) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { executionStatus, ...nodeDataWithoutStatus } = node.data as any;
        return {
          id: node.id,
          workflowId: id,
          nodeType: node.type as 'shellScript' | 'httpRequest',
          data: typeof nodeDataWithoutStatus === 'string' ? nodeDataWithoutStatus : JSON.stringify(nodeDataWithoutStatus),
          positionX: node.position.x,
          positionY: node.position.y,
          orderIndex: index,
        };
      });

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
      const result = await executeMutation.mutateAsync(id) as { executionId: number };
      message.success('工作流已启动');
      navigate(`/workflows/${id}/executions/${result.executionId}`);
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
          initialNodes={(nodesWithStatus || workflow?.nodes || []).map((n: WorkflowNode) => ({
            id: String(n.id),
            type: n.nodeType as 'shellScript' | 'httpRequest',
            position: { x: n.positionX, y: n.positionY },
            data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
          }))}
          initialEdges={(workflow?.edges || []).map((e: WorkflowEdge) => ({
            id: String(e.id),
            source: String(e.sourceNodeId),
            target: String(e.targetNodeId),
            type: e.edgeType || 'smoothstep',
            animated: e.animated,
          }))}
          executionId={executionId}
          onViewNodeLogs={handleViewNodeLogs}
        />
      </div>

      {/* Node logs drawer */}
      {selectedNodeIdForLogs && executionId && (
        <NodeLogsViewer
          open={logsDrawerOpen}
          onClose={() => setLogsDrawerOpen(false)}
          executionId={executionId}
          nodeId={String(selectedNodeIdForLogs)}
          workflowId={id ?? undefined}
        />
      )}
    </div>
  );
}
