# Phase 13: Announcement & Frontend Integration - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-04-28
**Phase:** 13-announcement-frontend-integration
**Areas discussed:** Banner展示方式, 优先级与视觉设计, 管理员公告管理, 数据模型与API

---

## Area 1: Banner展示方式

| Option | Description | Selected |
|--------|-------------|----------|
| Dashboard顶部Banner（推荐） | 公告以横幅形式出现在欢迎标题下方，标题+内容+关闭按钮，颜色条区分优先级 | ✓ |
| Dashboard卡片区域 | 公告以Card列表形式展示在Dashboard下方区域 | |
| 独立公告中心页面 | 公告不自动出现在Dashboard，需进入专门公告页面查看 | |

**User's choice:** Dashboard顶部Banner
**Notes:** Banner at top of Dashboard, with close button

---

| Option | Description | Selected |
|--------|-------------|----------|
| 仅当前会话可关闭（推荐） | 刷新页面后公告重新出现 | |
| 永久隐藏（per-user） | 关闭后对该用户隐藏，需后端记录已读状态 | ✓ |
| 不可关闭 | 公告必须阅读，无法关闭 | |

**User's choice:** 永久隐藏（per-user）
**Notes:** Need backend tracking of read status per user

---

## Area 2: 优先级与视觉设计

| Option | Description | Selected |
|--------|-------------|----------|
| 左侧颜色条 + 标签文字（推荐） | Banner左侧4px颜色条：normal=蓝, high=橙, urgent=红。配合Tag文字 | ✓ |
| 纯文字 + 标签 | 无颜色条，仅用Tag显示优先级文字和背景色 | |
| 背景色区分 | 整个Banner背景变色 | |

**User's choice:** 左侧颜色条 + 标签文字
**Notes:** Like Alertmanager alert severity style

---

| Option | Description | Selected |
|--------|-------------|----------|
| Urgent不可关闭（推荐） | urgent优先级公告强制显示，不显示关闭按钮 | ✓ |
| Urgent也可关闭 | 所有优先级都可以关闭，但urgent关闭时需要二次确认 | |

**User's choice:** Urgent不可关闭
**Notes:** Ensure urgent announcements are always seen

---

## Area 3: 管理员公告管理

| Option | Description | Selected |
|--------|-------------|----------|
| 独立公告管理页面（推荐） | 侧边栏添加「系统公告」菜单项，进入独立公告管理页面 | ✓ |
| 用户管理页面内嵌 | 公告管理作为「用户管理」页面的一个Tab | |
| 仪表盘右上角快捷入口 | Dashboard右上角有「发布公告」按钮 | |

**User's choice:** 独立公告管理页面
**Notes:** Single responsibility, separate from user management

---

| Option | Description | Selected |
|--------|-------------|----------|
| 列表页 + Modal编辑（推荐） | 公告列表页展示所有公告，点击编辑按钮弹出Modal修改 | ✓ |
| 内联编辑 | 公告列表每行直接可编辑 | |
| 跳转详情页 | 点击公告进入详情页再编辑 | |

**User's choice:** 列表页 + Modal编辑
**Notes:** Standard table + modal pattern

---

## Area 4: 数据模型与API

| Option | Description | Selected |
|--------|-------------|----------|
| 基础字段集 | id, title, content, priority, is_pinned, created_by, created_at, updated_at | |
| 扩展字段集（推荐） | 基础字段 + start_time（定时发布）, expired_at（过期时间） | ✓ |
| 最简字段集 | id, title, content, priority, created_by, created_at | |

**User's choice:** 扩展字段集
**Notes:** Support scheduled publishing and expiration

---

| Option | Description | Selected |
|--------|-------------|----------|
| RESTful资源分组（推荐） | POST/GET/PUT/DELETE /announcements, GET /announcements/active | ✓ |
| CRUD统一端点 | 用查询参数区分行为 | |

**User's choice:** RESTful资源分组
**Notes:** Consistent with Phase 12 pending-users pattern

---

| Option | Description | Selected |
|--------|-------------|----------|
| 优先级 + 时间（推荐） | 按priority降序（urgent>high>normal），同优先级按created_at降序 | ✓ |
| 仅按时间 | 完全按created_at降序 | |
| 置顶优先 + 优先级 + 时间 | is_pinned > priority > created_at | |

**User's choice:** 优先级 + 时间
**Notes:** Urgent always first

---

## Deferred Ideas

None — discussion stayed within phase scope.

