-- 添加 Prometheus 配置菜单项 (Phase 18)
-- 查找监控中心的父菜单ID
-- 假设监控中心菜单 (monitoring) 的 sort_order 约为 10-20

INSERT INTO menus (name, path, icon, parent_id, sort_order, is_active, created_at, updated_at)
SELECT 'Prometheus 配置', '/monitoring/configs', 'LineChartOutlined', id, 30, true, NOW(), NOW()
FROM menus WHERE path = '/monitoring' AND parent_id = 0
ON DUPLICATE KEY UPDATE is_active = true, updated_at = NOW();
