ALTER TABLE `delivery_environments`
    DROP KEY `idx_delivery_environments_argocd_instance_id`,
    DROP COLUMN `argocd_instance_id`;

DROP TABLE IF EXISTS `delivery_platform_settings`;
DROP TABLE IF EXISTS `delivery_argocd_instances`;
DROP TABLE IF EXISTS `delivery_git_providers`;
