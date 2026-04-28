# Phase 13: Announcement & Frontend Integration - Context

**Gathered:** 2026-04-28
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 13 delivers: 公告系统完整功能 — 后端 CRUD API + 前端管理页面 + Dashboard 横幅展示。

**This phase includes:**
- ANNOUNCEMENT-01: 管理员创建系统公告（标题、内容、优先级：normal/high/urgent）
- ANNOUNCEMENT-02: 管理员查看、编辑、删除已发布的公告
- ANNOUNCEMENT-03: 所有登录用户在 Dashboard 看到公告横幅，按优先级排序

**This phase does NOT include:**
- 邮件通知（EMAIL-01，属于 v1.4+）
- 公告阅读统计（属于 v1.4+）

</domain>

<decisions>
## Implementation Decisions

### Dashboard Banner 展示
- **D-01:** Banner 位置：Dashboard 顶部横幅
  - 公告以横幅形式出现在欢迎标题下方
  - 结构：左侧颜色条 + 标题 + 内容摘要 + 关闭按钮
  - 标题下方显示优先级 Tag

### 优先级视觉设计
- **D-02:** 三种优先级视觉区分：左侧 4px 颜色条 + Tag 文字
  - `normal` = 蓝色（`#1890ff`）
  - `high` = 橙色（`#faad14`）
  - `urgent` = 红色（`#ff4d4f`）
  - 类 Alertmanager 告警级别风格

### 关闭行为
- **D-03:** normal/high 优先级：用户可永久关闭（per-user，记录已读状态）
- **D-04:** urgent 优先级：**不可关闭**，强制显示直到过期
  - 确保紧急通知必读
- **D-05:** 已读状态追踪：后端需记录 user_id + announcement_id
  - 方案：独立的 `user_announcement_reads` 关联表
  - `is_read` 记录表：user_id, announcement_id, read_at

### 管理员公告管理
- **D-06:** 管理入口：**独立公告管理页面**
  - 侧边栏添加「系统公告」菜单项
  - 职责单一，与其他管理功能分离
- **D-07:** 编辑模式：**列表页 + Modal 编辑**
  - 标准表格 + 弹窗模式
  - 符合 Phase 10 established patterns

### 数据模型
- **D-08:** Announcement 模型扩展字段集：
  ```
  id, title, content,
  priority (enum: normal/high/urgent),
  is_pinned (bool, 置顶标志),
  start_time (定时发布时间, nullable),
  expired_at (过期时间, nullable),
  created_by (admin_id),
  created_at, updated_at
  ```
- **D-09:** UserAnnouncementRead 关联表：
  ```
  user_id, announcement_id, read_at
  ```
  - 用于追踪用户的已读/已关闭状态

### API 端点设计
- **D-10:** RESTful 资源分组端点：
  - `POST /api/v1/announcements` — 创建公告（admin）
  - `GET /api/v1/announcements` — 公告列表（admin）
  - `GET /api/v1/announcements/:id` — 公告详情（admin）
  - `PUT /api/v1/announcements/:id` — 编辑公告（admin）
  - `DELETE /api/v1/announcements/:id` — 删除公告（admin）
  - `GET /api/v1/announcements/active` — 获取当前有效公告（所有登录用户）
  - `POST /api/v1/announcements/:id/read` — 标记已读（所有登录用户）
- **D-11:** 路由注册到 `routes/router.go` 的 `RegisterAnnouncementRoutes`
- **D-12:** admin 端点需要 Casbin 策略校验（仅 admin 角色可访问）

### 排序规则
- **D-13:** 公告排序规则：按 priority 降序（urgent > high > normal），同优先级按 created_at 降序（最新优先）
  - 紧急公告始终在最前

### 已读状态实现
- **D-14:** 用户访问 `/api/v1/announcements/active` 时，后端过滤：
  - 只返回未过期的（start_time <= now <= expired_at）
  - 只返回用户未读过的（排除 user_announcement_reads 中存在的记录）
- **D-15:** 前端用户点击「×」关闭时，调用 `POST /api/v1/announcements/:id/read` 记录已读

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Requirements
- `.planning/REQUIREMENTS.md` §ANNOUNCEMENT — ANNOUNCEMENT-01~03, SESSION-01~03
- `.planning/ROADMAP.md` §Phase 13 — Phase 13 goal, success criteria, requirements mapping
- `.planning/STATE.md` — v1.3 用户管理与注册审批 milestone

### Prior Phase Context
- `.planning/phases/11-auth-foundation-data-models/11-CONTEXT.md` — Phase 11 决策：用户状态、Refresh Token、httpOnly cookie
- `.planning/phases/12-user-management-backend/12-CONTEXT.md` — Phase 12 决策：审批端点风格、RESTful 资源分组模式
- `.planning/phases/10-frontend-integration/10-CONTEXT.md` — Phase 10 established patterns（Ant Design v5、TanStack Query、Zustand、Skeleton、分页、Tab结构）

### Existing Code
- `models/user_approval.go` — 参考 ApprovalRecord 模式建立 Announcement 模型
- `routes/user.go` — Phase 12 pending-users 路由风格参考
- `services/user_service.go` — Service 层模式参考
- `controllers/user_controller.go` — Controller 层模式参考
- `frontend/src/pages/DashboardPage.tsx` — Banner 横幅将嵌入此页面
- `frontend/src/pages/Monitoring/components/AlertList.tsx` — Tag 颜色区分模式参考
- `frontend/src/api/client.ts` — API client 模式
- `frontend/src/App.tsx` — 路由结构，需添加 `/announcements` 页面

### UI Design Contract
- `.planning/phases/10-frontend-integration/10-UI-SPEC.md` — Phase 10 UI patterns（卡片、Tab、Skeleton）

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `AlertList.tsx` — Tag 颜色区分模式（severityColors map）可直接迁移到 Announcement
- `DashboardPage.tsx` — Banner 横幅嵌入点
- Ant Design `Alert` 组件 — 可用于 Banner 实现（closable, showIcon, type）
- Ant Design `message` 全局提示 — 供创建/编辑/删除后使用

### Established Patterns
- Ant Design v5 组件库
- TanStack Query `useQuery` + `useMutation` 数据获取
- Zustand store（authStore、kubernetesStore 模式）
- 统一 API client（`frontend/src/api/client.ts`）
- Table 列表页模式：columns 定义 + pagination + empty state
- Modal 表单编辑模式（如 `CredentialModal.tsx`, `HostModal.tsx`）

### Integration Points
- 侧边栏菜单：MainLayout 需要添加「系统公告」菜单
- API 层：新建 `frontend/src/api/announcement.ts`
- 路由：App.tsx 添加 `/announcements` 路由
- 状态：新建 `frontend/src/stores/announcementStore.ts`（或使用 authStore 扩展）

</codebase_context>

<specifics>
## Specific Ideas

- Banner 横幅使用 Ant Design `Alert` 组件，设置 `closable` 和 `type` 参数
- 公告管理页面放在 `frontend/src/pages/Announcements/` 目录
- 公告优先级枚举：`AnnouncementPriorityNormal`, `AnnouncementPriorityHigh`, `AnnouncementPriorityUrgent`
- 前端可复用 Phase 10 的 Page Layout 模式

</specifics>

<deferred>
## Deferred Ideas

### Scope Creep Redirected
- 邮件通知（EMAIL-01）→ v1.4+
- 公告阅读统计 → v1.4+
- 批量公告操作 → v1.4+

### Reviewed Todos (not folded)
None — no matching todos found.

</deferred>

---

*Phase: 13-announcement-frontend-integration*
*Context gathered: 2026-04-28*
