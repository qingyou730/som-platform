-- 添加工作流编排菜单项 (Phase 34)

INSERT INTO menus (name, path, icon, parent_id, sort_order, is_active, created_at, updated_at)
SELECT '工作流编排', '/workflows', 'BranchesOutlined', id, 50, true, NOW(), NOW()
FROM menus WHERE path = '' AND parent_id = 0 AND name = '运维中心'
ON DUPLICATE KEY UPDATE is_active = true, updated_at = NOW();