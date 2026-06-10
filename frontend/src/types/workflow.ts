import type { Node, Edge, NodeChange, EdgeChange, Handle, Position, NodeProps } from '@xyflow/react';

export type { Node, Edge, NodeChange, EdgeChange, Handle, Position, NodeProps };

// Node data interfaces for custom nodes
export interface ShellScriptNodeData {
  label: string;
  hostId?: number;
  scriptId?: number;
  parameters: string;
  executionStatus?: WorkflowNodeExecutionStatus;
}

// Workflow status type
export type WorkflowStatus = 'draft' | 'running' | 'completed' | 'failed';

// API format for WorkflowNode (before conversion to ReactFlow)
export interface WorkflowNode {
  id: string;
  workflowId?: number;
  nodeType: 'shellScript' | 'condition' | 'approval';
  data: any; // Will be JSON string in API, object in ReactFlow
  positionX: number;
  positionY: number;
  orderIndex?: number;
}

// API format for WorkflowEdge
export interface WorkflowEdge {
  id: string;
  workflowId?: number;
  sourceNodeId: string;
  targetNodeId: string;
  edgeType?: string;
  animated?: boolean;
  sourceHandle?: string;
  targetHandle?: string;
}

// Full workflow with nodes and edges
export interface Workflow {
  id: number;
  name: string;
  description?: string;
  status: WorkflowStatus;
  requiresApproval?: boolean;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
}

// List item (without nodes/edges)
export interface WorkflowListItem {
  id: number;
  name: string;
  description?: string;
  status: WorkflowStatus;
  requiresApproval?: boolean;
  createdAt: string;
  updatedAt: string;
}

// Request types
export interface CreateWorkflowRequest {
  name: string;
  description?: string;
}

export interface UpdateWorkflowRequest {
  name?: string;
  description?: string;
  status?: WorkflowStatus;
  requiresApproval?: boolean;
}

// Execution status
export type WorkflowExecutionStatus = 'pending' | 'running' | 'completed' | 'failed';

// Workflow execution model (mirrors backend)
export interface WorkflowExecution {
  id: number;
  executionId: number;
  workflowId: number;
  status: WorkflowExecutionStatus;
  execType: string;
  currentNodeId?: number;
  startedAt?: string;
  completedAt?: string;
  result?: string;
  createdBy: number;
  createdAt: string;
}

// Node execution status
export type WorkflowNodeExecutionStatus = 'pending' | 'running' | 'success' | 'failed';

// Node execution record
export interface WorkflowNodeExecution {
  id: number;
  executionId: number;
  nodeId: number;
  nodeName?: string;
  status: WorkflowNodeExecutionStatus;
  startedAt?: string;
  completedAt?: string;
  exitCode?: number;
  error?: string;
}

// Log entry from SSE
export interface WorkflowExecutionLog {
  id?: number;
  executionId?: number;
  nodeId: number;
  nodeName?: string;
  logType: string;
  logContent: string;
  timestamp?: string;
  exitCode?: number;
}

// Workflow state interface (for Zustand store)
export interface WorkflowState {
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  workflowId: number | null;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  addNode: (node: Node) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  setSelectedNode: (id: string | null) => void;
  setWorkflowId: (id: number | null) => void;
  loadWorkflow: (nodes: Node[], edges: Edge[], workflowId: number) => void;
  clearCanvas: () => void;
}
