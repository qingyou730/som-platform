-- Allow reusing a template chart version after soft delete.
ALTER TABLE `delivery_template_versions`
  DROP INDEX `idx_delivery_template_version`,
  ADD UNIQUE KEY `idx_delivery_template_version` (`template_id`, `chart_version`, `deleted_at`);
