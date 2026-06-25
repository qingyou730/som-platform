CREATE TABLE IF NOT EXISTS `delivery_runtime_approvals` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `release_id` BIGINT UNSIGNED NOT NULL COMMENT '发布单ID',
    `stage` VARCHAR(40) NOT NULL COMMENT '运行期审批阶段: promote/promote_full/abort',
    `approver_id` BIGINT UNSIGNED NOT NULL COMMENT '审批人ID',
    `decision` VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT 'pending/approved/rejected',
    `comment` TEXT COMMENT '审批意见',
    `decided_at` DATETIME(3) NULL COMMENT '审批时间',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    UNIQUE KEY `idx_delivery_runtime_approval_release_stage_approver` (`release_id`, `stage`, `approver_id`),
    KEY `idx_delivery_runtime_approvals_release_id` (`release_id`),
    KEY `idx_delivery_runtime_approvals_approver_id` (`approver_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps Rollout运行期审批';
