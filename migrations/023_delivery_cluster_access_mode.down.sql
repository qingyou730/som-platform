ALTER TABLE `delivery_clusters`
    DROP KEY `idx_delivery_clusters_access_mode`,
    DROP KEY `idx_delivery_clusters_argocd_instance_id`,
    DROP COLUMN `access_mode`,
    DROP COLUMN `argocd_instance_id`;
