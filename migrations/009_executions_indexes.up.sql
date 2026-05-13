-- Composite index on most common query pattern (time + status)
CREATE INDEX idx_executions_created_at_status ON executions(created_at, status);

-- Single column index on script_id for script-filtered queries
CREATE INDEX idx_executions_script_id ON executions(script_id);