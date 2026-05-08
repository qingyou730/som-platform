# Phase 13: Announcement & Frontend Integration - Research

**Researched:** 2026-04-28
**Domain:** Announcement system backend CRUD + Frontend dashboard banner integration
**Confidence:** HIGH

## Summary

Phase 13 delivers the complete announcement system: backend CRUD API for admin management and a priority-based banner display on the Dashboard for all logged-in users. The implementation follows existing Phase 10/11/12 patterns: GORM-based data model, service layer, controller pattern for backend, and Ant Design v5 + TanStack Query for frontend.

**Primary recommendation:** Implement Announcement model with `UserAnnouncementRead` association, create `AnnouncementService` + `AnnouncementController`, expose RESTful endpoints, and integrate Alert-based banners on Dashboard with priority-based color coding.

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Banner 位置：Dashboard 顶部横幅（欢迎标题下方）
- **D-02:** 三种优先级视觉区分：normal=蓝色, high=橙色, urgent=红色（左侧4px颜色条 + Tag）
- **D-03:** normal/high 优先级：用户可永久关闭（per-user已读追踪）
- **D-04:** urgent 优先级：不可关闭，强制显示直到过期
- **D-05:** 已读状态追踪：独立的 `user_announcement_reads` 关联表
- **D-06:** 管理入口：独立公告管理页面（侧边栏「系统公告」菜单）
- **D-07:** 编辑模式：列表页 + Modal 编辑（Phase 10 patterns）
- **D-08:** Announcement 模型字段：id, title, content, priority, is_pinned, start_time, expired_at, created_by, created_at, updated_at
- **D-09:** UserAnnouncementRead 关联表：user_id, announcement_id, read_at
- **D-10:** API 端点：POST/GET/PUT/DELETE /api/v1/announcements, GET /api/v1/announcements/active, POST /api/v1/announcements/:id/read
- **D-11:** 路由注册到 routes/router.go 的 RegisterAnnouncementRoutes
- **D-12:** admin 端点需要 Casbin 策略校验
- **D-13:** 排序规则：priority 降序（urgent > high > normal），同优先级 created_at 降序
- **D-14:** /active 端点过滤：只返回未过期且用户未读过的
- **D-15:** 前端关闭时调用 POST /api/v1/announcements/:id/read

### Claude's Discretion
- 分页参数命名（page/pageSize）
- 错误响应的具体错误码
- 公告内容摘要显示逻辑（前50字符？完整显示？）

### Deferred Ideas (OUT OF SCOPE)
- 邮件通知（EMAIL-01）→ v1.4+
- 公告阅读统计 → v1.4+
- 批量公告操作 → v1.4+

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ANNOUNCEMENT-01 | 管理员创建系统公告（标题、内容、优先级：normal/high/urgent） | D-08: Announcement model supports priority enum; D-10: POST /announcements endpoint |
| ANNOUNCEMENT-02 | 管理员查看、编辑、删除已发布的公告 | D-10: Full CRUD endpoints; D-07: Table + Modal pattern |
| ANNOUNCEMENT-03 | 所有登录用户在 Dashboard 看到公告横幅，按优先级排序 | D-01: Dashboard banner position; D-02/D-13: Priority-based sorting and colors |

## Standard Stack

### Backend
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| GORM v2 | latest | ORM | Project standard, used in all phases |
| Gin | v1.10.x | HTTP framework | Project standard |

### Frontend
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Ant Design | v5.x | UI component library | Project standard |
| TanStack Query | v5.x | Data fetching/caching | Project standard |
| Alert (Ant Design) | built-in | Banner display | Component for priority-based alerts |
| Tag (Ant Design) | built-in | Priority tag display | Reuse from AlertList.tsx pattern |

**Installation:**
```bash
# Backend: No new dependencies (using existing GORM + Gin)
# Frontend: No new dependencies (using existing Ant Design + TanStack Query)
```

## Architecture Patterns

### Recommended Project Structure

```
backend/
├── models/
│   ├── announcement.go          # Announcement model (D-08)
│   └── user_announcement_read.go # UserAnnouncementRead model (D-09)
├── services/
│   └── announcement_service.go  # AnnouncementService (CRUD + active query)
├── controllers/
│   └── announcement_controller.go # AnnouncementController
└── routes/
    ├── announcement_routes.go    # RegisterAnnouncementRoutes (D-11)
    └── router.go                # Register announcement routes

frontend/src/
├── api/
│   └── announcement.ts          # API client for announcements
├── hooks/
│   └── useAnnouncements.ts      # TanStack Query hooks
├── pages/
│   ├── DashboardPage.tsx        # Add Alert banner (D-01)
│   └── Announcements/
│       ├── index.tsx            # Admin list page
│       └── AnnouncementModal.tsx # Create/Edit modal
└── components/
    └── AnnouncementBanner.tsx   # Reusable banner component
```

### Pattern 1: Backend Service Layer

Following existing `user_service.go` pattern:

```go
// models/announcement.go
type Announcement struct {
    ID          uint       `gorm:"primaryKey" json:"id"`
    Title       string     `gorm:"type:varchar(255);not null" json:"title"`
    Content     string     `gorm:"type:text;not null" json:"content"`
    Priority    string     `gorm:"type:enum('normal','high','urgent');default:'normal'" json:"priority"`
    IsPinned    bool       `gorm:"default:false" json:"isPinned"`
    StartTime   *time.Time `json:"startTime"`
    ExpiredAt   *time.Time `json:"expiredAt"`
    CreatedBy   uint       `gorm:"not null" json:"createdBy"`
    CreatedAt   time.Time  `json:"createdAt"`
    UpdatedAt   time.Time  `json:"updatedAt"`
}

// models/user_announcement_read.go (D-09)
type UserAnnouncementRead struct {
    UserID         uint      `gorm:"primaryKey" json:"userId"`
    AnnouncementID uint     `gorm:"primaryKey" json:"announcementId"`
    ReadAt         time.Time `json:"readAt"`
}
```

### Pattern 2: Frontend Banner Component

Following `AlertList.tsx` severityColors pattern (D-02):

```typescript
// AnnouncementBanner.tsx
const priorityColors = {
  normal: { bg: '#e6f4ff', border: '#1890ff', tag: 'blue' },
  high: { bg: '#fff7e6', border: '#faad14', tag: 'orange' },
  urgent: { bg: '#fff1f0', border: '#ff4d4f', tag: 'red' },
};

// Alert component for banner (closable based on priority, D-03/D-04)
// normal/high = closable={true}, urgent = closable={false}
```

### Pattern 3: Admin List + Modal Pattern

Following `CredentialsPage.tsx` + `CredentialModal.tsx` pattern (D-07):

```typescript
// Announcements/index.tsx
// Table with columns: priority tag, title, start_time, expired_at, actions
// Actions: Edit (opens modal), Delete (confirm dialog)
// Pagination: page, pageSize
// Floating operation button: top-right "发布公告"

// AnnouncementModal.tsx
// Form fields: title (input), content (textarea), priority (select), is_pinned (switch)
// start_time, expired_at (date pickers, optional)
// Validation: title required, content required
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| 已读状态 tracking | Custom implementation | Separate `user_announcement_reads` table | Simpler query, proper relation |
| Priority-based display | Custom CSS | Ant Design Alert + Tag | Already styled, accessible |
| Announcement CRUD | ad-hoc SQL | GORM model + service layer | Consistent with project patterns |

## Common Pitfalls

### Pitfall 1: Active announcements filtering complexity
**What goes wrong:** Querying active announcements with multiple conditions (not expired, not read, within time window) becomes slow or incorrect.
**How to avoid:** Use GORM scopes with proper indexes on `expired_at`, `start_time`. Filter at DB level, not in-memory.
**Verification:** Test with expired announcements still appearing, or read announcements reappearing.

### Pitfall 2: Frontend banner state persistence
**What goes wrong:** User closes banner but it reappears after page refresh.
**How to avoid:** Track read status server-side via `POST /:id/read` API, not localStorage. Dashboard query `/active` should exclude read announcements.
**Verification:** Close banner → refresh page → banner should stay closed (for normal/high priority).

### Pitfall 3: Urgent announcement bypass
**What goes wrong:** Urgent announcements being closeable by user despite D-04 requirement.
**How to avoid:** Backend should never return `closable: true` for urgent priority. Frontend enforces this, but backend validates.
**Verification:** Create urgent announcement → verify `closable` field is always false in API response.

### Pitfall 4: Announcement list missing pagination
**What goes wrong:** Admin list returns all announcements causing slow load.
**How to avoid:** Use same pagination pattern as CredentialsPage: `page` + `pageSize` query params.
**Verification:** Create 50+ announcements → verify pagination works correctly.

## Code Examples

### Backend: AnnouncementService (Key Methods)

```go
// services/announcement_service.go
func (s *AnnouncementService) List(page, pageSize int) ([]Announcement, int64, error) {
    var announcements []Announcement
    var total int64
    query := s.db.Model(&Announcement{})
    query.Count(&total)
    query.Offset((page-1)*pageSize).Limit(pageSize).
        Order("FIELD(priority,'urgent','high','normal'), created_at DESC").
        Find(&announcements)
    return announcements, total, nil
}

func (s *AnnouncementService) GetActiveForUser(userID uint) ([]Announcement, error) {
    var announcements []Announcement
    now := time.Now()
    err := s.db.Model(&Announcement{}).
        Where("expired_at IS NULL OR expired_at > ?", now).
        Where("start_time IS NULL OR start_time <= ?", now).
        Where("id NOT IN (SELECT announcement_id FROM user_announcement_reads WHERE user_id = ?)", userID).
        Order("FIELD(priority,'urgent','high','normal'), created_at DESC").
        Find(&announcements).Error
    return announcements, err
}

func (s *AnnouncementService) MarkAsRead(userID, announcementID uint) error {
    read := &UserAnnouncementRead{
        UserID:         userID,
        AnnouncementID: announcementID,
        ReadAt:         time.Now(),
    }
    return s.db.Create(read).Error
}
```

### Frontend: Dashboard Integration (D-01)

```typescript
// DashboardPage.tsx - Banner embedding point
import { AnnouncementBanner } from '../components/AnnouncementBanner';

export default function DashboardPage() {
  return (
    <div>
      <Title level={4} className="mb-6">欢迎使用 SOM-Platform</Title>
      <AnnouncementBanner />  {/* Insert here - below welcome title */}
      {/* ... existing stats cards ... */}
    </div>
  );
}
```

### Frontend: AnnouncementBanner Component (D-02, D-03, D-04)

```typescript
// components/AnnouncementBanner.tsx
const priorityConfig = {
  normal: { type: 'info' as const, closable: true, color: '#1890ff' },
  high: { type: 'warning' as const, closable: true, color: '#faad14' },
  urgent: { type: 'error' as const, closable: false, color: '#ff4d4f' },
};

export function AnnouncementBanner() {
  const { announcements } = useActiveAnnouncements();
  
  if (!announcements.length) return null;
  
  return (
    <div className="space-y-3 mb-6">
      {announcements.map(ann => {
        const config = priorityConfig[ann.priority];
        return (
          <Alert
            key={ann.id}
            type={config.type}
            closable={config.closable}
            showIcon
            icon={<NotificationOutlined />}
            message={
              <span style={{ borderLeft: `4px solid ${config.color}`, paddingLeft: 8 }}>
                <Tag color={config.color}>{ann.priority === 'urgent' ? '紧急' : ann.priority === 'high' ? '重要' : '普通'}</Tag>
                {ann.title}
              </span>
            }
            description={ann.content.substring(0, 100)}
            onClose={() => markAsRead(ann.id)}
          />
        );
      })}
    </div>
  );
}
```

### API Response Format (Following Project Standard)

```typescript
// GET /api/v1/announcements/active response
{
  "code": 0,
  "message": "success",
  "data": [
    {
      "id": 1,
      "title": "系统维护通知",
      "content": "将于今晚10点进行系统维护...",
      "priority": "urgent",
      "isPinned": false,
      "startTime": "2026-04-28T10:00:00Z",
      "expiredAt": "2026-04-29T10:00:00Z",
      "createdAt": "2026-04-28T10:00:00Z"
    }
  ]
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Banner in localStorage | Server-side read tracking via association table | Phase 13 | Allows cross-device persistence, proper UX |
| Single close state | Per-announcement read status | Phase 13 | Each announcement tracked independently |

**Deprecated/outdated:**
- None for this phase.

## Open Questions

1. **Announcement content display length**
   - What's unclear: Should content show full text or truncate? What about very long announcements?
   - Recommendation: Show first 100 characters with "查看详情" link in v1.4+, or expand inline.

2. **Multiple active announcements rendering**
   - What's unclear: If 5 urgent announcements exist, do they all render as separate banners?
   - Recommendation: Render all active announcements stacked, with maximum 3 visible and "还有N条公告" collapse.

3. **Menu icon for announcements**
   - What we know: Sidebar needs "系统公告" menu item under System/Management group.
   - What's unclear: Which icon to use (BellOutlined? NotificationOutlined?)
   - Recommendation: Use `NotificationOutlined` from Ant Design icons, consistent with AlertList.

## Environment Availability

Step 2.6: SKIPPED (no external dependencies identified — pure code/config changes following existing patterns)

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` + React Testing Library (if added) |
| Config file | None — existing project test infrastructure |
| Quick run command | `go test ./... -run Announcement -v` |
| Full suite command | `go test ./... -v` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| ANNOUNCEMENT-01 | Admin creates announcement | unit | `go test ./services -run TestAnnouncementService_Create` | needs new |
| ANNOUNCEMENT-02 | Admin list/edit/delete | unit | `go test ./services -run TestAnnouncementService_List` | needs new |
| ANNOUNCEMENT-03 | User sees active announcements | unit | `go test ./services -run TestAnnouncementService_GetActiveForUser` | needs new |

### Wave 0 Gaps
- [ ] `services/announcement_service_test.go` — covers ANNOUNCEMENT-01~03
- [ ] `models/announcement_test.go` — model validation tests
- [ ] Framework install: N/A — using existing Go test framework

*(If no gaps: "None — existing test infrastructure covers all phase requirements")*

## Sources

### Primary (HIGH confidence)
- `models/user_approval.go` — Reference model pattern for Announcement
- `services/user_service.go` — Service layer pattern (List, pagination, Transaction)
- `controllers/user_controller.go` — Controller pattern (request binding, response)
- `routes/user.go` — Route registration pattern with Casbin middleware
- `frontend/src/pages/Monitoring/components/AlertList.tsx` — severityColors pattern for priority mapping
- `frontend/src/pages/DashboardPage.tsx` — Banner embedding point
- `frontend/src/pages/Operations/CredentialsPage.tsx` — Table + Modal admin pattern
- `frontend/src/layouts/MainLayout.tsx` — Sidebar menu structure

### Secondary (MEDIUM confidence)
- Phase 10/11/12 established patterns via context files
- Ant Design v5 Alert documentation (component capabilities verified)

### Tertiary (LOW confidence)
- None

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries are project standards
- Architecture: HIGH — follows established Phase 10/11/12 patterns exactly
- Pitfalls: MEDIUM — identified from general experience, not yet validated in this codebase

**Research date:** 2026-04-28
**Valid until:** 2026-05-28 (30 days for stable domain)
