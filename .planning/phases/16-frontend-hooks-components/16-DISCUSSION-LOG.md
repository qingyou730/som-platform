# Phase 16: Frontend Hooks & Components - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-29
**Phase:** 16-frontend-hooks-components
**Areas discussed:** Hook API 设计, StatusBadge 组件, RoleAssignmentModal, ApprovalHistoryDrawer, 组件间数据流

---

## Hook API 设计

| Option | Description | Selected |
|--------|-------------|----------|
| useUsers(status, page, pageSize) | 分别传参，简单直接 | |
| useUsers({ status, page, pageSize }) | options object 模式，参数多时更清晰 | ✓ |
| useUsers(status?) + 内部自动分页 | 不分页，useInfiniteQuery 加载更多 | |

**User's choice:** useUsers({ status, page, pageSize })
**Notes:** options object 清晰可扩展

---

| Option | Description | Selected |
|--------|-------------|----------|
| staleTime: Infinity | 数据变化才刷新，节省请求 | |
| staleTime: 5min | 5分钟后自动重新获取 | |
| 不同策略区分 | Roles:∞, Users:1min, History:30s | ✓ |

**User's choice:** 不同策略区分

---

| Option | Description | Selected |
|--------|-------------|----------|
| Roles: ∞, Users: 1min, History: 30s | 平衡性能和实时性 | ✓ |
| Roles: ∞, Users: 30s, History: 30s | 更快的响应 | |
| 全部 ∞ | 全部永久缓存 | |

**User's choice:** Roles: ∞, Users: 1min, History: 30s

---

## StatusBadge 组件

| Option | Description | Selected |
|--------|-------------|----------|
| 独立组件 + Ant Design Tag | 新建组件，用 Tag + color mapping | |
| 内联映射函数 | 在 Table column render 里直接写颜色 | |
| CSS + className | Tailwind CSS class，颜色映射用 className | ✓ |

**User's choice:** CSS + className

---

| Option | Description | Selected |
|--------|-------------|----------|
| 独立组件 | 新建 UserStatusBadge.tsx，接收 status prop | ✓ |
| 内联函数 | 不建组件文件，直接调辅助函数 | |

**User's choice:** 独立组件

---

## RoleAssignmentModal

| Option | Description | Selected |
|--------|-------------|----------|
| 独立 Modal 组件 | 新建 RoleAssignmentModal.tsx，Form + Select | ✓ |
| 内联 Modal | 在 Page 内部直接写 Modal JSX | |

**User's choice:** 独立 Modal 组件

---

| Option | Description | Selected |
|--------|-------------|----------|
| 预选当前角色 | Select 默认选中 user.roleId | ✓ |
| 不预选，提示选择 | Select placeholder | |

**User's choice:** 预选当前角色

---

## ApprovalHistoryDrawer

| Option | Description | Selected |
|--------|-------------|----------|
| 侧边 Drawer | Ant Design Drawer，从右侧滑出 | ✓ |
| Modal 弹窗 | Modal 弹窗展示 | |
| 内联展开行 | Table row expandable | |

**User's choice:** 侧边 Drawer

---

| Option | Description | Selected |
|--------|-------------|----------|
| 操作类型 + 管理员 + 时间 + 原因 | 完整信息展示 | ✓ |
| 时间 + 原因（简化） | 只展示时间和原因 | |
| 操作类型 + 时间 + 原因 | 管理员用当前登录人代替 | |

**User's choice:** 操作类型 + 管理员 + 时间 + 原因

---

| Option | Description | Selected |
|--------|-------------|----------|
| 「暂无审批记录」 | 空状态提示 | ✓ |
| 空白不提示 | 无记录时显示空白 | |

**User's choice:** 「暂无审批记录」

---

## 组件间数据流

| Option | Description | Selected |
|--------|-------------|----------|
| 精确 invalidate | onSuccess 时 invalidate ['users'] 和 ['pending-users'] | |
| 全部 invalidate | queryClient.invalidateQueries() 全部刷新 | |
| 精确 + refetch | invalidate 后再加 refetchQueries | ✓ |

**User's choice:** 精确 + refetch

---

## Claude's Discretion

以下区域由 Claude 自行决定实现细节：
- `useAssignRole` 具体调用哪个 API endpoint（POST/PUT），参考 Phase 15 实现
- StatusBadge 的具体 Tailwind className 颜色值（pending: yellow, approved: green, rejected: red 已确定）
- ApprovalHistoryDrawer 的具体布局和样式（Drawer 宽度、列表格式）

## Deferred Ideas

- 用户列表页面集成 → Phase 17
- 导航菜单配置 → Phase 17
- 状态 Tab 筛选逻辑 → Phase 17
