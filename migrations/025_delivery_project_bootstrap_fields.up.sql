ALTER TABLE `delivery_projects`
    ADD COLUMN `bootstrap_status` VARCHAR(30) NOT NULL DEFAULT 'pending' COMMENT '项目初始化状态' AFTER `status`,
    ADD COLUMN `bootstrap_mr_url` VARCHAR(500) NULL COMMENT '项目初始化MR地址' AFTER `bootstrap_status`,
    ADD COLUMN `bootstrap_mr_iid` VARCHAR(50) NULL COMMENT '项目初始化MR IID' AFTER `bootstrap_mr_url`,
    ADD COLUMN `bootstrap_source_branch` VARCHAR(150) NULL COMMENT '项目初始化源分支' AFTER `bootstrap_mr_iid`,
    ADD COLUMN `bootstrap_target_branch` VARCHAR(150) NULL COMMENT '项目初始化目标分支' AFTER `bootstrap_source_branch`,
    ADD COLUMN `bootstrap_commit` VARCHAR(100) NULL COMMENT '项目初始化提交ID' AFTER `bootstrap_target_branch`,
    ADD COLUMN `bootstrapped_at` DATETIME(3) NULL COMMENT '项目初始化完成时间' AFTER `bootstrap_commit`,
    ADD KEY `idx_delivery_projects_bootstrap_status` (`bootstrap_status`);
