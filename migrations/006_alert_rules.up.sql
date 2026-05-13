-- Create alert_rules table (Phase 29)

CREATE TABLE IF NOT EXISTS `alert_rules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `expr` text NOT NULL COMMENT 'PromQL expression',
  `for_duration` varchar(50) DEFAULT NULL COMMENT 'Duration before alerting (e.g., 5m)',
  `severity` varchar(20) NOT NULL DEFAULT 'warning' COMMENT 'critical, warning, info',
  `labels` json DEFAULT NULL COMMENT 'Alert labels as JSON array',
  `annotations` json DEFAULT NULL COMMENT 'Alert annotations as JSON array',
  `description` text DEFAULT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `cluster_id` bigint unsigned NOT NULL,
  `created_by` varchar(100) DEFAULT NULL,
  `created_at` datetime(3) DEFAULT NULL,
  `updated_at` datetime(3) DEFAULT NULL,
  `deleted_at` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_alert_rules_cluster_id` (`cluster_id`),
  KEY `idx_alert_rules_deleted_at` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
