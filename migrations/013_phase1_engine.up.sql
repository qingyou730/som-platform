-- Migration: 013_phase1_engine
-- Phase 1: 执行引擎强化
-- 1. 系统设置表（企微配置等）
-- 2. workflow_edges 添加 source_handle 字段（条件分支用）
-- 3. approvals 添加 node_id 字段（审批节点用）

-- 1. 系统设置表
CREATE TABLE IF NOT EXISTS `system_settings` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `setting_key` VARCHAR(100) NOT NULL UNIQUE COMMENT '配置键',
    `setting_value` TEXT COMMENT '配置值（JSON格式）',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    INDEX `idx_settings_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='系统配置表';

-- 插入默认的企微配置
INSERT INTO `system_settings` (`setting_key`, `setting_value`) VALUES
('wecom', '{"webhook_url":"","token":"","encoding_aes_key":"","platform_url":"http://localhost:5173","enabled":false}')
ON DUPLICATE KEY UPDATE `setting_key` = VALUES(`setting_key`);

-- 2. workflow_edges 添加 source_handle 字段
ALTER TABLE `workflow_edges` ADD COLUMN `source_handle` VARCHAR(50) DEFAULT '' COMMENT '源节点输出手柄（如 condition 的 true/false）' AFTER `animated`;

-- 3. approvals 添加 node_id 字段
ALTER TABLE `approvals` ADD COLUMN `node_id` BIGINT UNSIGNED NULL COMMENT '关联的审批节点ID（NULL=工作流级审批）' AFTER `execution_id`,
    ADD INDEX `idx_approvals_node_id` (`node_id`);
