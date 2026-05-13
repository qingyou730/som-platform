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

// Workflow state interface
export interface WorkflowState {
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  addNode: (node: Node) => void;
  updateNodeData: (id: string, data: Record<string, unknown>) => void;
  setSelectedNode: (id: string | null) => void;
}
