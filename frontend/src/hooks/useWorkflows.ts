import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workflowApi } from '../api/workflow';
import type {
  Workflow,
  CreateWorkflowRequest,
  UpdateWorkflowRequest,
  WorkflowNode,
  WorkflowEdge,
} from '../types/workflow';

// List all workflows
export function useWorkflows() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['workflows'],
    queryFn: workflowApi.list,
  });

  return {
    workflows: data?.list || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}

// Get single workflow with nodes and edges
export function useWorkflow(id: number | null) {
  return useQuery({
    queryKey: ['workflows', id],
    queryFn: () => workflowApi.get(id!),
    enabled: id !== null,
  });
}

// Create new workflow
export function useCreateWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateWorkflowRequest) => workflowApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflows'] }),
  });
}

// Update workflow metadata
export function useUpdateWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateWorkflowRequest }) =>
      workflowApi.update(id, data),
    onSuccess: (_, { id }) => queryClient.invalidateQueries({ queryKey: ['workflows', id] }),
  });
}

// Delete workflow
export function useDeleteWorkflow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => workflowApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workflows'] }),
  });
}

// Check workflow name availability
export function useCheckWorkflowName() {
  return useMutation({
    mutationFn: (name: string) => workflowApi.checkName(name),
  });
}

// Save workflow canvas (nodes and edges)
export function useSaveWorkflowCanvas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, nodes, edges }: { id: number; nodes: WorkflowNode[]; edges: WorkflowEdge[] }) =>
      workflowApi.saveCanvas(id, nodes, edges),
    onSuccess: (_, { id }) => queryClient.invalidateQueries({ queryKey: ['workflows', id] }),
  });
}
