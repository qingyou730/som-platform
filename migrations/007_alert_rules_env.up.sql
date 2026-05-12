-- Change alert_rules from cluster_id to env (Phase 29)

ALTER TABLE alert_rules CHANGE COLUMN cluster_id env VARCHAR(50) NOT NULL DEFAULT 'production';

-- Add index for env
ALTER TABLE alert_rules ADD INDEX idx_alert_rules_env (env);
