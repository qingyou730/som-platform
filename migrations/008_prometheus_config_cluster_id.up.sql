-- Add cluster_id to prometheus_configs (Phase 29)
-- This allows looking up which K8s cluster hosts each Prometheus environment

ALTER TABLE prometheus_configs ADD COLUMN cluster_id BIGINT UNSIGNED NOT NULL DEFAULT 1 AFTER environment;

-- Add index for cluster_id
ALTER TABLE prometheus_configs ADD INDEX idx_prometheus_configs_cluster_id (cluster_id);

-- Add foreign key constraint (optional, requires FK support)
-- ALTER TABLE prometheus_configs ADD CONSTRAINT fk_prometheus_configs_cluster FOREIGN KEY (cluster_id) REFERENCES k8s_clusters(id);
