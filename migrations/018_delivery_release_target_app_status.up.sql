ALTER TABLE `delivery_releases`
    ADD COLUMN `target_app_status` VARCHAR(40) DEFAULT '' COMMENT '目标服务实例状态' AFTER `target_chart_version`;
