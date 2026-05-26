-- Migration: 012_add_approval_fields
-- 审批工作流功能
-- 1. 创建工作流审批记录表
-- 2. workflows 表添加 requires_approval 字段

CREATE TABLE IF NOT EXISTS `approvals` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `execution_id` BIGINT UNSIGNED NOT NULL UNIQUE COMMENT '关联的工作流执行记录ID',
    `workflow_id` BIGINT UNSIGNED NOT NULL COMMENT '关联的工作流ID',
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending' COMMENT '审批状态: pending/approved/rejected',
    `requester_id` BIGINT UNSIGNED NOT NULL COMMENT '申请人用户ID',
    `approver_id` BIGINT UNSIGNED NULL COMMENT '审批人用户ID',
    `approval_reason` TEXT COMMENT '审批理由/拒绝原因',
    `wechat_msg_id` VARCHAR(64) COMMENT '企微消息ID(用于幂等)',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX `idx_approvals_workflow_id` (`workflow_id`),
    INDEX `idx_approvals_status` (`status`),
    INDEX `idx_approvals_requester_id` (`requester_id`),
    INDEX `idx_approvals_approver_id` (`approver_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='审批记录表';

ALTER TABLE `workflows` ADD COLUMN `requires_approval` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否需要审批才能执行' AFTER `status`;
