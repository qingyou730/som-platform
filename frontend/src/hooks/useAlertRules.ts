import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { alertRuleApi } from '../api/alertRuleApi';
import type { CreateAlertRuleRequest, UpdateAlertRuleRequest } from '../types/alertRule';

// Hook for listing alert rules by cluster
export function useAlertRules(clusterId: number) {
  return useQuery({
    queryKey: ['alert-rules', clusterId],
    queryFn: () => alertRuleApi.list(clusterId),
    refetchInterval: 60000,
    enabled: !!clusterId,
  });
}

// Hook for getting a single alert rule
export function useAlertRule(id: number) {
  return useQuery({
    queryKey: ['alert-rules', id],
    queryFn: () => alertRuleApi.get(id),
    enabled: !!id,
  });
}

// Hook for creating an alert rule
export function useCreateAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAlertRuleRequest) => alertRuleApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
    },
  });
}

// Hook for updating an alert rule
export function useUpdateAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateAlertRuleRequest }) =>
      alertRuleApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
    },
  });
}

// Hook for deleting an alert rule
export function useDeleteAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => alertRuleApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
    },
  });
}

// Hook for validating PromQL expressions
export function useValidatePromQL() {
  return useMutation({
    mutationFn: ({ query, env }: { query: string; env: string }) =>
      alertRuleApi.validate(query, env),
  });
}
