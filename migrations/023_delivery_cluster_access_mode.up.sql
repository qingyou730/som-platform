ALTER TABLE `delivery_clusters`
    ADD COLUMN `argocd_instance_id` BIGINT UNSIGNED NULL COMMENT '绑定的Argo CD实例ID' AFTER `project_id`,
    ADD COLUMN `access_mode` VARCHAR(30) NOT NULL DEFAULT 'register' COMMENT '集群接入模式' AFTER `name`,
    ADD KEY `idx_delivery_clusters_argocd_instance_id` (`argocd_instance_id`),
    ADD KEY `idx_delivery_clusters_access_mode` (`access_mode`);
