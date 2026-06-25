CREATE TABLE IF NOT EXISTS `delivery_git_providers` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL COMMENT 'Git服务名称',
    `base_url` VARCHAR(500) NOT NULL COMMENT 'GitLab地址',
    `token` TEXT COMMENT '加密后的访问Token',
    `default_branch` VARCHAR(100) NOT NULL DEFAULT 'main' COMMENT '默认分支',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
    `is_default` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否默认',
    `description` TEXT COMMENT '说明',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_git_providers_name` (`name`),
    KEY `idx_delivery_git_providers_is_default` (`is_default`),
    KEY `idx_delivery_git_providers_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps Git服务配置';

CREATE TABLE IF NOT EXISTS `delivery_argocd_instances` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL COMMENT 'Argo CD实例名称',
    `base_url` VARCHAR(500) NOT NULL COMMENT 'Argo CD地址',
    `token` TEXT COMMENT '加密后的访问Token',
    `namespace` VARCHAR(100) NOT NULL DEFAULT 'argocd' COMMENT 'Argo CD安装命名空间',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
    `is_default` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否默认',
    `last_check_status` VARCHAR(30) DEFAULT '' COMMENT '最近检查状态',
    `last_check_message` TEXT COMMENT '最近检查信息',
    `last_checked_at` DATETIME(3) NULL COMMENT '最近检查时间',
    `description` TEXT COMMENT '说明',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_argocd_instances_name` (`name`),
    KEY `idx_delivery_argocd_instances_is_default` (`is_default`),
    KEY `idx_delivery_argocd_instances_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps Argo CD实例配置';

CREATE TABLE IF NOT EXISTS `delivery_platform_settings` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `default_git_provider_id` BIGINT UNSIGNED NULL COMMENT '默认Git服务ID',
    `default_argo_cd_instance_id` BIGINT UNSIGNED NULL COMMENT '默认Argo CD实例ID',
    `uat_required_approvals` INT NOT NULL DEFAULT 1 COMMENT 'UAT默认审批人数',
    `prod_required_approvals` INT NOT NULL DEFAULT 2 COMMENT 'PROD默认审批人数',
    `allow_uat_self_approve` TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'UAT是否允许自审',
    `allow_prod_self_approve` TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'PROD是否允许自审',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    KEY `idx_delivery_platform_settings_default_git_provider_id` (`default_git_provider_id`),
    KEY `idx_delivery_platform_settings_default_argo_cd_instance_id` (`default_argo_cd_instance_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps平台默认配置';

ALTER TABLE `delivery_environments`
    ADD COLUMN `argocd_instance_id` BIGINT UNSIGNED NULL COMMENT '绑定的Argo CD实例ID' AFTER `git_branch`,
    ADD KEY `idx_delivery_environments_argocd_instance_id` (`argocd_instance_id`);

INSERT INTO `delivery_platform_settings` (`id`, `uat_required_approvals`, `prod_required_approvals`, `allow_uat_self_approve`, `allow_prod_self_approve`)
SELECT 1, 1, 2, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM `delivery_platform_settings` WHERE `id` = 1);
