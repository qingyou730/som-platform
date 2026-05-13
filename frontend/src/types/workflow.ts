import { Node, Edge, NodeChange, EdgeChange, Handle, Position, NodeProps } from '@xyflow/react';

export { Node, Edge, NodeChange, EdgeChange, Handle, Position, NodeProps };

// Node data interfaces for custom nodes
export interface ShellScriptNodeData {
  label: string;
  scriptPath: string;
  parameters: Record<string, string>;
}

export interface HttpRequestNodeData {
  label: string;
  url: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers: Record<string, string>;
  body: string;
}

// Workflow status type
export type WorkflowStatus = 'draft' | 'running' | 'completed' | 'failed';

// API format for WorkflowNode (before conversion to ReactFlow)
export interface WorkflowNode {
  id: string;
  workflowId?: number;
  nodeType: 'shellScript' | 'httpRequest';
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
}

// Full workflow with nodes and edges
export interface Workflow {
  id: number;
  name: string;
  description?: string;
  status: WorkflowStatus;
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
