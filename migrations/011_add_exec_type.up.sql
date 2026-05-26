-- Add execution type column to distinguish single_node vs full_chain executions
ALTER TABLE workflow_executions
ADD COLUMN exec_type VARCHAR(20) DEFAULT 'single_node' AFTER status,
ADD INDEX idx_exec_type (exec_type);
