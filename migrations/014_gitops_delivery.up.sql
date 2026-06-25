-- Migration: 014_gitops_delivery
-- GitOps 应用交付模块基础数据模型

CREATE TABLE IF NOT EXISTS `delivery_projects` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL COMMENT '项目名称',
    `code` VARCHAR(100) NOT NULL COMMENT '项目编码',
    `git_repo_url` VARCHAR(500) NOT NULL COMMENT '项目 GitOps 仓库地址',
    `git_provider` VARCHAR(30) NOT NULL DEFAULT 'gitlab' COMMENT 'Git 服务类型',
    `default_branch` VARCHAR(100) NOT NULL DEFAULT 'main' COMMENT '默认分支',
    `owner_team` VARCHAR(100) DEFAULT '' COMMENT '负责团队',
    `description` TEXT COMMENT '项目说明',
    `status` VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active/disabled',
    `created_by` BIGINT UNSIGNED NOT NULL COMMENT '创建人',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_projects_code` (`code`),
    KEY `idx_delivery_projects_created_by` (`created_by`),
    KEY `idx_delivery_projects_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps交付项目';

CREATE TABLE IF NOT EXISTS `delivery_approval_policies` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL COMMENT '审批策略名称',
    `environment_type` VARCHAR(20) NOT NULL COMMENT 'uat/prod',
    `required_approvals` INT NOT NULL DEFAULT 1 COMMENT '所需审批人数',
    `required_roles` TEXT COMMENT '所需审批角色JSON',
    `allow_self_approve` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否允许自审',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_approval_policy_name_env` (`name`, `environment_type`),
    KEY `idx_delivery_approval_policies_environment_type` (`environment_type`),
    KEY `idx_delivery_approval_policies_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps发布审批策略';

CREATE TABLE IF NOT EXISTS `delivery_environments` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `project_id` BIGINT UNSIGNED NOT NULL COMMENT '项目ID',
    `name` VARCHAR(50) NOT NULL COMMENT '环境名',
    `type` VARCHAR(20) NOT NULL COMMENT 'uat/prod',
    `git_branch` VARCHAR(100) NOT NULL COMMENT '环境目标分支',
    `argo_cd_project` VARCHAR(100) NOT NULL COMMENT 'Argo CD Project',
    `argo_cd_cluster_name` VARCHAR(100) NOT NULL COMMENT 'Argo CD目标集群名称',
    `namespace` VARCHAR(100) NOT NULL DEFAULT 'default' COMMENT '目标命名空间',
    `approval_policy_id` BIGINT UNSIGNED NULL COMMENT '审批策略ID',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_env_project_name` (`project_id`, `name`),
    KEY `idx_delivery_environments_approval_policy_id` (`approval_policy_id`),
    KEY `idx_delivery_environments_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps交付环境';

CREATE TABLE IF NOT EXISTS `delivery_clusters` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `project_id` BIGINT UNSIGNED NOT NULL COMMENT '项目ID',
    `name` VARCHAR(100) NOT NULL COMMENT '集群显示名',
    `argo_cd_cluster_name` VARCHAR(100) NOT NULL COMMENT 'Argo CD集群名称',
    `api_server` VARCHAR(255) DEFAULT '' COMMENT 'API Server地址',
    `namespace` VARCHAR(100) NOT NULL DEFAULT 'default' COMMENT '默认命名空间',
    `credential_ref` VARCHAR(255) DEFAULT '' COMMENT '凭据引用',
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT 'pending/ready/error',
    `last_checked_at` DATETIME(3) NULL COMMENT '最近检查时间',
    `last_check_message` TEXT COMMENT '最近检查结果',
    `created_by` BIGINT UNSIGNED NOT NULL COMMENT '创建人',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_cluster_project_name` (`project_id`, `name`),
    KEY `idx_delivery_clusters_argocd_cluster_name` (`argo_cd_cluster_name`),
    KEY `idx_delivery_clusters_created_by` (`created_by`),
    KEY `idx_delivery_clusters_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps业务集群接入';

CREATE TABLE IF NOT EXISTS `delivery_templates` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `name` VARCHAR(100) NOT NULL COMMENT '模板名称',
    `code` VARCHAR(100) NOT NULL COMMENT '模板编码',
    `chart_repo_url` VARCHAR(500) NOT NULL COMMENT 'Chart仓库地址',
    `chart_path` VARCHAR(255) NOT NULL COMMENT 'Chart路径',
    `chart_version` VARCHAR(100) NOT NULL COMMENT 'Chart版本/tag',
    `values_schema` LONGTEXT COMMENT 'values schema JSON',
    `description` TEXT COMMENT '模板说明',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_templates_code` (`code`),
    KEY `idx_delivery_templates_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps部署模板';

CREATE TABLE IF NOT EXISTS `delivery_apps` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `project_id` BIGINT UNSIGNED NOT NULL COMMENT '项目ID',
    `environment_id` BIGINT UNSIGNED NOT NULL COMMENT '环境ID',
    `service_name` VARCHAR(100) NOT NULL COMMENT '服务名',
    `template_id` BIGINT UNSIGNED NOT NULL COMMENT '模板ID',
    `chart_version` VARCHAR(100) NOT NULL COMMENT '服务锁定的Chart版本',
    `values_path` VARCHAR(255) NOT NULL COMMENT 'values文件路径',
    `application_path` VARCHAR(255) NOT NULL COMMENT 'Application文件路径',
    `argo_cd_app_name` VARCHAR(150) NOT NULL COMMENT 'Argo CD Application名称',
    `status` VARCHAR(20) NOT NULL DEFAULT 'draft' COMMENT 'draft/active/disabled',
    `created_by` BIGINT UNSIGNED NOT NULL COMMENT '创建人',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_app_env_service` (`environment_id`, `service_name`),
    KEY `idx_delivery_apps_project_id` (`project_id`),
    KEY `idx_delivery_apps_template_id` (`template_id`),
    KEY `idx_delivery_apps_argocd_app_name` (`argo_cd_app_name`),
    KEY `idx_delivery_apps_created_by` (`created_by`),
    KEY `idx_delivery_apps_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps服务实例';

CREATE TABLE IF NOT EXISTS `delivery_releases` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `app_id` BIGINT UNSIGNED NOT NULL COMMENT '服务实例ID',
    `environment_id` BIGINT UNSIGNED NOT NULL COMMENT '环境ID',
    `title` VARCHAR(200) NOT NULL COMMENT '发布标题',
    `description` TEXT COMMENT '发布说明',
    `image_tag` VARCHAR(255) DEFAULT '' COMMENT '镜像Tag',
    `source_branch` VARCHAR(150) DEFAULT '' COMMENT 'MR源分支',
    `target_branch` VARCHAR(150) NOT NULL COMMENT 'MR目标分支',
    `mr_url` VARCHAR(500) DEFAULT '' COMMENT 'MR地址',
    `mr_iid` VARCHAR(100) DEFAULT '' COMMENT 'MR IID',
    `base_commit` VARCHAR(100) DEFAULT '' COMMENT '基础commit',
    `head_commit` VARCHAR(100) DEFAULT '' COMMENT '变更commit',
    `argo_cd_revision` VARCHAR(100) DEFAULT '' COMMENT 'Argo CD同步revision',
    `status` VARCHAR(40) NOT NULL DEFAULT 'draft' COMMENT '发布状态',
    `created_by` BIGINT UNSIGNED NOT NULL COMMENT '申请人',
    `approved_at` DATETIME(3) NULL,
    `merged_at` DATETIME(3) NULL,
    `synced_at` DATETIME(3) NULL,
    `finished_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    KEY `idx_delivery_releases_app_id` (`app_id`),
    KEY `idx_delivery_releases_environment_id` (`environment_id`),
    KEY `idx_delivery_releases_status` (`status`),
    KEY `idx_delivery_releases_created_by` (`created_by`),
    KEY `idx_delivery_releases_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps发布单';

CREATE TABLE IF NOT EXISTS `delivery_release_changes` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `release_id` BIGINT UNSIGNED NOT NULL COMMENT '发布单ID',
    `file_path` VARCHAR(255) NOT NULL COMMENT '变更文件',
    `before_yaml` LONGTEXT COMMENT '变更前YAML',
    `after_yaml` LONGTEXT COMMENT '变更后YAML',
    `diff` LONGTEXT COMMENT 'Diff内容',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    KEY `idx_delivery_release_changes_release_id` (`release_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps发布变更';

CREATE TABLE IF NOT EXISTS `delivery_approvals` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `release_id` BIGINT UNSIGNED NOT NULL COMMENT '发布单ID',
    `approver_id` BIGINT UNSIGNED NOT NULL COMMENT '审批人',
    `decision` VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected',
    `comment` TEXT COMMENT '审批意见',
    `decided_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY `idx_delivery_approval_release_approver` (`release_id`, `approver_id`),
    KEY `idx_delivery_approvals_release_id` (`release_id`),
    KEY `idx_delivery_approvals_approver_id` (`approver_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps发布审批记录';

CREATE TABLE IF NOT EXISTS `delivery_operations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `release_id` BIGINT UNSIGNED NULL COMMENT '发布单ID',
    `app_id` BIGINT UNSIGNED NOT NULL COMMENT '服务实例ID',
    `action` VARCHAR(40) NOT NULL COMMENT 'sync/promote/abort/retry/restart/rollback',
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT 'pending/running/succeeded/failed',
    `operator_id` BIGINT UNSIGNED NOT NULL COMMENT '操作人',
    `argo_cd_revision` VARCHAR(100) DEFAULT '' COMMENT 'Argo CD revision',
    `request_payload` LONGTEXT COMMENT '请求参数JSON',
    `result_payload` LONGTEXT COMMENT '返回结果JSON',
    `message` TEXT COMMENT '结果信息',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    KEY `idx_delivery_operations_release_id` (`release_id`),
    KEY `idx_delivery_operations_app_id` (`app_id`),
    KEY `idx_delivery_operations_operator_id` (`operator_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps发布操作审计';

INSERT IGNORE INTO `delivery_approval_policies`
    (`name`, `environment_type`, `required_approvals`, `required_roles`, `allow_self_approve`, `enabled`)
VALUES
    ('UAT发布审批', 'uat', 1, '["delivery_approver"]', 1, 1),
    ('PROD发布审批', 'prod', 2, '["delivery_owner","delivery_ops"]', 0, 1);
