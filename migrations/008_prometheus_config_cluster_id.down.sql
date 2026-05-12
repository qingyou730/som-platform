-- Remove cluster_id from prometheus_configs

ALTER TABLE prometheus_configs DROP COLUMN cluster_id;
