// Approval status type
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

// Approval record (matchs backend models.ApprovalResponse)
export interface Approval {
  id: number;
  executionId: number;
  workflowId: number;
  workflowName?: string;
  status: ApprovalStatus;
  requesterId: number;
  requesterName?: string;
  approverId?: number;
  approverName?: string;
  approvalReason?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}
