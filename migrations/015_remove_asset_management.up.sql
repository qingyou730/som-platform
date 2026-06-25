-- Migration: 015_remove_asset_management
-- Remove legacy asset management menu, permissions and tables.

DELETE FROM `menus`
WHERE `path` IN ('/assets', '/assets/servers', '/assets/services')
   OR `name` = '资产概览';

DELETE FROM `casbin_rule`
WHERE `v1` = '/assets'
   OR `v1` LIKE '/api/v1/assets/%'
   OR `v1` = '/api/v1/assets';

DROP TABLE IF EXISTS `asset_tags`;
DROP TABLE IF EXISTS `servers`;
DROP TABLE IF EXISTS `services`;
