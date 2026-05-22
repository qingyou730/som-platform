import apiClient from './client';
import type {
  Workflow,
  WorkflowListItem,
  CreateWorkflowRequest,
  UpdateWorkflowRequest,
  WorkflowNode,
  WorkflowEdge,
  WorkflowExecution,
  WorkflowNodeExecution,
  WorkflowExecutionLog,
} from '../types/workflow';

// Convert ReactFlow nodes/edges to API format
export function workflowToApi(workflow: Workflow) {
  return {
    ...workflow,
    nodes: workflow.nodes.map(n => ({
      id: n.id,
      nodeType: n.nodeType,
      data: JSON.stringify(n.data), // Serialize JSON
      positionX: n.positionX,
      positionY: n.positionY,
      orderIndex: n.orderIndex || 0,
    })),
    edges: workflow.edges.map(e => ({
      id: e.id,
      sourceNodeId: e.sourceNodeId,
      targetNodeId: e.targetNodeId,
      edgeType: e.edgeType || 'smoothstep',
      animated: e.animated !== false,
    })),
  };
}

// Convert API response to ReactFlow format
export function apiToWorkflow(data: any): Workflow {
  return {
    ...data,
    nodes: data.nodes?.map((n: any) => ({
      id: String(n.id),
      nodeType: n.nodeType,
      data: typeof n.data === 'string' ? JSON.parse(n.data) : n.data,
      positionX: n.positionX,
      positionY: n.positionY,
      orderIndex: n.orderIndex,
    })) || [],
    edges: data.edges?.map((e: any) => ({
      id: String(e.id),
      sourceNodeId: String(e.sourceNodeId),
      targetNodeId: String(e.targetNodeId),
      edgeType: e.edgeType,
      animated: e.animated,
    })) || [],
  };
}

export const workflowApi = {
  list: async (): Promise<{ list: WorkflowListItem[]; total: number }> => {
    const response = await apiClient.get('/workflows');
    return response.data.data || { list: [] };
  },

  get: async (id: number): Promise<Workflow> => {
    const response = await apiClient.get(`/workflows/${id}`);
    return apiToWorkflow(response.data.data);
  },

  create: async (data: CreateWorkflowRequest): Promise<Workflow> => {
    const response = await apiClient.post('/workflows', data);
    return response.data.data || { list: [] };
  },

  update: async (id: number, data: UpdateWorkflowRequest): Promise<Workflow> => {
    const response = await apiClient.put(`/workflows/${id}`, data);
    return response.data.data || { list: [] };
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/workflows/${id}`);
  },

  checkName: async (name: string): Promise<{ available: boolean }> => {
    const response = await apiClient.get(`/workflows/check-name/${encodeURIComponent(name)}`);
    return response.data.data || { list: [] };
  },

  saveCanvas: async (id: number, nodes: WorkflowNode[], edges: WorkflowEdge[]): Promise<Workflow> => {
    const response = await apiClient.put(`/workflows/${id}/canvas`, { nodes, edges });
    return apiToWorkflow(response.data.data);
  },

  // Start workflow execution (returns execution ID immediately)
  startExecution: async (workflowId: number): Promise<{ executionId: number }> => {
    const response = await apiClient.post(`/workflows/${workflowId}/execute`);
    return response.data.data || { list: [] };
  },

  // Get execution status
  getExecution: async (executionId: number): Promise<WorkflowExecution> => {
    const response = await apiClient.get(`/workflow-executions/${executionId}`);
    return response.data.data || { list: [] };
  },

  // Get node executions for an execution
  getNodeExecutions: async (executionId: number): Promise<{ list: WorkflowNodeExecution[] }> => {
    const response = await apiClient.get(`/workflow-executions/${executionId}/nodes`);
    return response.data.data || { list: [] };
  },

  // Get logs for a specific node execution
  getNodeExecutionLogs: async (executionId: number, nodeId: number): Promise<{ list: WorkflowExecutionLog[] }> => {
    const response = await apiClient.get(`/workflow-executions/${executionId}/nodes/${nodeId}/logs`);
    return response.data.data || { list: [] };
  },

  // Get historical logs for a specific node across all executions
  getNodeHistoricalLogs: async (nodeId: number): Promise<{ list: WorkflowExecutionLog[] }> => {
    const response = await apiClient.get(`/workflows/nodes/${nodeId}/historical-logs`);
    return response.data.data || { list: [] };
  },

  // List executions for a workflow
  listExecutions: async (workflowId: number): Promise<{ list: WorkflowExecution[] }> => {
    const response = await apiClient.get(`/workflows/${workflowId}/executions`);
    return response.data.data || { list: [] };
  },
};