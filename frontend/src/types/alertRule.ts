// AlertRule TypeScript type definitions

export interface AlertRule {
  id: number;
  name: string;
  expr: string;
  forDuration?: string; // 可选，0 表示立即
  severity: 'critical' | 'warning' | 'info';
  labels: Record<string, string>; // JSON 对象
  annotations: Record<string, string>; // JSON 对象
  description?: string;
  enabled: boolean;
  clusterId: number;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAlertRuleRequest {
  name: string;
  expr: string;
  forDuration?: string;
  severity: 'critical' | 'warning' | 'info';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  description?: string;
  enabled?: boolean;
  clusterId: number;
}

export type UpdateAlertRuleRequest = Partial<CreateAlertRuleRequest>;

export interface PromQLValidationResult {
  valid: boolean;
  error?: string;
}

export interface ListAlertRulesRequest {
  clusterId: number;
  page?: number;
  pageSize?: number;
}
