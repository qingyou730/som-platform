import { useRef, useCallback, useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, message, Space, Typography, Spin, Dropdown, Badge, Switch, Tooltip } from 'antd';
import { ArrowLeftOutlined, SaveOutlined, PlayCircleOutlined, HistoryOutlined, AuditOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { readCanvasData } from './WorkflowCanvas/WorkflowCanvas';
import WorkflowCanvas from './WorkflowCanvas/WorkflowCanvas';
import { useWorkflow, useSaveWorkflowCanvas, useUpdateWorkflow } from '../hooks/useWorkflows';
import { workflowApi } from '../api/workflow';
import { NodeLogsViewer } from '../components/workflow/NodeLogsViewer';
import type { WorkflowNodeExecution, WorkflowNode, WorkflowEdge, WorkflowExecution } from '../types/workflow';

const { Title } = Typography;

function isWorkflowExecutionTerminal(status?: WorkflowExecution['status']) {
  return status === 'completed' || status === 'failed';
}

export default function WorkflowEditorPage() {
  const navigate = useNavigate();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const id = params.id ? parseInt(params.id, 10) : null;
  const executionIdParam = searchParams.get('executionId');
  const executionId = executionIdParam ? parseInt(executionIdParam, 10) : undefined;

  const { data: workflow, error, isLoading } = useWorkflow(id);
  const saveCanvasMutation = useSaveWorkflowCanvas();
  const updateWorkflowMutation = useUpdateWorkflow();

  // requiresApproval state
  const [requiresApproval, setRequiresApproval] = useState(false);

  // Sync requiresApproval from loaded workflow
  useEffect(() => {
    if (workflow) {
      setRequiresApproval(workflow.requiresApproval ?? false);
    }
  }, [workflow]);

  const { data: executionDetail } = useQuery({
    queryKey: ['workflow-executions', executionId],
    queryFn: () => workflowApi.getExecution(executionId!),
    enabled: !!executionId,
    refetchInterval: (query) => {
      const execution = query.state.data;
      if (!executionId || isWorkflowExecutionTerminal(execution?.status)) return false;
      return 2000;
    },
  });

  // Fetch node executions if executionId is provided
  const { data: nodeExecutions } = useQuery({
    queryKey: ['workflow-executions', executionId, 'nodes'],
    queryFn: async () => {
      const result = await workflowApi.getNodeExecutions(executionId!);
      return result || { list: [] };
    },
    enabled: !!executionId,
    refetchInterval: (query) => {
      if (!executionId || isWorkflowExecutionTerminal(executionDetail?.status)) return false;
      const data = query.state.data;
      if (data?.list?.length) {
        const allDone = data.list.every(
          (n: WorkflowNodeExecution) => n.status === 'success' || n.status === 'failed'
        );
        if (allDone) return false;
      }
      return executionId ? 2000 : false;
    },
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

      const canvasData = readCanvasData();
      if (!canvasData) {
        message.error('无法获取画布数据');
        return;
      }

      const { nodes, edges } = canvasData;
      const nodeIdSet = new Set(nodes.map((node) => node.id));
      const nodeTypeById = new Map(nodes.map((node) => [node.id, node.type]));
      const invalidEdges = edges.filter((edge) => !nodeIdSet.has(edge.source) || !nodeIdSet.has(edge.target));
      const invalidConditionEdges = edges.filter(
        (edge) =>
          nodeTypeById.get(edge.source) === 'condition' &&
          edge.sourceHandle !== 'true' &&
          edge.sourceHandle !== 'false'
      );

      if (invalidEdges.length > 0) {
        message.error('存在指向已删除节点的连线，请清理后再保存');
        return;
      }
      if (invalidConditionEdges.length > 0) {
        message.error('条件节点连线必须从“是/否”出口重新连接');
        return;
      }

      // Convert ReactFlow nodes to API format
      // Strip executionStatus since it's runtime state, not workflow definition
      const apiNodes = nodes.map((node, index) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { executionStatus, ...nodeDataWithoutStatus } = node.data as any;
        return {
          id: node.id,
          workflowId: id,
          nodeType: node.type as WorkflowNode['nodeType'],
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
        sourceHandle: edge.sourceHandle || '',
        targetHandle: edge.targetHandle || '',
      }));

      await saveCanvasMutation.mutateAsync({ id, nodes: apiNodes, edges: apiEdges });
      message.success('保存成功');
    } catch {
      message.error('保存失败');
    }
  }, [id, saveCanvasMutation]);

  const executeNodeMutation = useMutation({
    mutationFn: (nodeId: string) => workflowApi.executeNode(nodeId),
  });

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

  const handleExecuteNode = useCallback(async (nodeId: string) => {
    if (!id) return;
    try {
      const result = await executeNodeMutation.mutateAsync(nodeId) as { executionId: number };
      message.success('节点已启动执行');
      navigate(`/workflows/${id}/executions/${result.executionId}`);
    } catch {
      message.error('节点执行失败');
    }
  }, [id, executeNodeMutation, navigate]);

  const handleStartAll = useCallback(async () => {
    if (!id) return;
    try {
      // 先保存画布，确保最新数据入库
      await handleSave();
      const result = await executeMutation.mutateAsync(id) as { executionId: number };
      message.success('全链路已启动');
      navigate(`/workflows/${id}/executions/${result.executionId}`);
    } catch {
      message.error('全链路启动失败');
    }
  }, [id, handleSave, executeMutation, navigate]);

  const handleApprovalToggle = useCallback(async (checked: boolean) => {
    if (!id) return;
    setRequiresApproval(checked);
    try {
      await updateWorkflowMutation.mutateAsync({ id, data: { requiresApproval: checked } });
      message.success(checked ? '已启用审批' : '已关闭审批');
    } catch {
      message.error('更新审批设置失败');
      setRequiresApproval(!checked);
    }
  }, [id, updateWorkflowMutation]);

  // Execution history for dropdown navigation
  const { data: executionsData } = useQuery({
    queryKey: ['workflow-executions-history', id],
    queryFn: async () => {
      if (!id) return { list: [] };
      // Only show full_chain executions in workflow history
      const result = await workflowApi.listExecutions(id, 'full_chain');
      return result || { list: [] };
    },
    enabled: !!id,
  });

  const executions: WorkflowExecution[] = executionsData?.list || [];

  const executionMenuItems = executions.slice(0, 10).map((exec) => ({
    key: String(exec.id),
    label: (
      <span
        onClick={() => navigate(`/workflows/${id}/executions/${exec.id}`)}
        style={{ cursor: 'pointer' }}
      >
        <Badge
          status={exec.status === 'completed' ? 'success' : exec.status === 'failed' ? 'error' : exec.status === 'running' ? 'processing' : 'default'}
          style={{ marginRight: 8 }}
        />
        全链路 #{exec.id}
        <span style={{ marginLeft: 8, color: '#9ca3af', fontSize: 12 }}>
          {new Date(exec.createdAt).toLocaleString('zh-CN')}
        </span>
      </span>
    ),
  }));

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
          borderBottom: '1px solid #e6eaf0',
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
          <Tooltip title={requiresApproval ? '已启用审批，执行需审批' : '未启用审批，可直接执行'}>
            <Space style={{ color: '#6b7280' }}>
              <AuditOutlined />
              <span style={{ fontSize: 13 }}>需审批</span>
              <Switch
                size="small"
                checked={requiresApproval}
                onChange={handleApprovalToggle}
                loading={updateWorkflowMutation.isPending}
              />
            </Space>
          </Tooltip>
          <Button
            type="primary"
            icon={<PlayCircleOutlined />}
            onClick={handleStartAll}
            loading={executeMutation.isPending}
          >
            全链路运行
          </Button>
          <Dropdown
            menu={{ items: executionMenuItems.length > 0 ? executionMenuItems : [{ key: 'empty', label: '暂无执行记录', disabled: true }] }}
            placement="bottomRight"
          >
            <Button icon={<HistoryOutlined />}>
              执行历史
            </Button>
          </Dropdown>
        </Space>
      </div>
      <div style={{ flex: 1 }}>
        <WorkflowCanvas
          initialNodes={(nodesWithStatus || workflow?.nodes || []).map((n: WorkflowNode) => ({
            id: String(n.id),
            type: n.nodeType,
            position: { x: n.positionX, y: n.positionY },
            data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
          }))}
          initialEdges={(workflow?.edges || []).map((e: WorkflowEdge) => ({
            id: String(e.id),
            source: String(e.sourceNodeId),
            target: String(e.targetNodeId),
            sourceHandle: e.sourceHandle || null,
            targetHandle: e.targetHandle || null,
            type: e.edgeType || 'smoothstep',
            animated: e.animated,
            reconnectable: true,
          }))}
          executionId={executionId}
          onViewNodeLogs={handleViewNodeLogs}
          onExecuteNode={handleExecuteNode}
        />
      </div>

      {/* Node logs viewer (works without executionId — auto-loads latest logs) */}
      {selectedNodeIdForLogs && (
        <NodeLogsViewer
          open={logsDrawerOpen}
          onClose={() => setLogsDrawerOpen(false)}
          nodeId={String(selectedNodeIdForLogs)}
          executionId={executionId}
        />
      )}
    </div>
  );
}
