ALTER TABLE `delivery_releases`
    ADD COLUMN `target_chart_version` VARCHAR(100) DEFAULT '' COMMENT '目标Chart版本' AFTER `image_tag`;
