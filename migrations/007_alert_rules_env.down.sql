-- Revert alert_rules from env to cluster_id

ALTER TABLE alert_rules CHANGE COLUMN env cluster_id BIGINT UNSIGNED NOT NULL;

ALTER TABLE alert_rules DROP INDEX idx_alert_rules_env;
