CREATE TABLE IF NOT EXISTS `delivery_template_versions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `template_id` BIGINT UNSIGNED NOT NULL COMMENT '模板ID',
    `chart_version` VARCHAR(100) NOT NULL COMMENT 'Chart版本/tag',
    `values_schema` LONGTEXT COMMENT '该版本values schema JSON',
    `description` TEXT COMMENT '版本说明',
    `enabled` TINYINT(1) NOT NULL DEFAULT 1 COMMENT '是否启用',
    `is_default` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否默认版本',
    `deprecated` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否废弃',
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    `deleted_at` DATETIME(3) NULL,
    UNIQUE KEY `idx_delivery_template_version` (`template_id`, `chart_version`),
    KEY `idx_delivery_template_versions_is_default` (`is_default`),
    KEY `idx_delivery_template_versions_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='GitOps部署模板版本';

INSERT INTO `delivery_template_versions` (
    `template_id`,
    `chart_version`,
    `values_schema`,
    `description`,
    `enabled`,
    `is_default`,
    `deprecated`,
    `created_at`,
    `updated_at`
)
SELECT
    `delivery_templates`.`id`,
    `delivery_templates`.`chart_version`,
    `delivery_templates`.`values_schema`,
    `delivery_templates`.`description`,
    `delivery_templates`.`enabled`,
    1,
    0,
    NOW(3),
    NOW(3)
FROM `delivery_templates`
LEFT JOIN `delivery_template_versions`
    ON `delivery_template_versions`.`template_id` = `delivery_templates`.`id`
   AND `delivery_template_versions`.`chart_version` = `delivery_templates`.`chart_version`
   AND `delivery_template_versions`.`deleted_at` IS NULL
WHERE `delivery_templates`.`deleted_at` IS NULL
  AND `delivery_template_versions`.`id` IS NULL;
