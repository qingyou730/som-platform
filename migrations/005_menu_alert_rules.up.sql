-- 添加告警规则菜单项 (Phase 29)

INSERT INTO menus (name, path, icon, parent_id, sort_order, is_active, created_at, updated_at)
SELECT '告警规则', '/monitoring/alert-rules', 'LineChartOutlined', id, 20, true, NOW(), NOW()
FROM menus WHERE path = '' AND parent_id = 0 AND name = '监控中心'
ON DUPLICATE KEY UPDATE is_active = true, updated_at = NOW();
