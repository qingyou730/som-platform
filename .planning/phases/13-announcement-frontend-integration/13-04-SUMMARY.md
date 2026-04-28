---
phase: "13-announcement-frontend-integration"
plan: "04"
subsystem: "frontend"
tags:
  - "announcement"
  - "admin"
  - "crud"
  - "frontend"
dependency_graph:
  requires:
    - "13-01"
    - "13-02"
    - "13-03"
  provides:
    - "announcements-admin-page"
  affects:
    - "frontend/src/App.tsx"
    - "frontend/src/layouts/MainLayout.tsx"
tech_stack:
  added:
    - "frontend/src/pages/Announcements/index.tsx"
    - "frontend/src/pages/Announcements/AnnouncementModal.tsx"
    - "frontend/src/hooks/useAnnouncementsAdmin.ts"
  patterns:
    - "TanStack Query hooks pattern (useQuery + useMutation)"
    - "Table + Modal admin pattern per D-07"
    - "Ant Design v5 Form/Modal/Table/Select/Switch/DatePicker"
key_files:
  created:
    - "frontend/src/pages/Announcements/index.tsx"
    - "frontend/src/pages/Announcements/AnnouncementModal.tsx"
    - "frontend/src/hooks/useAnnouncementsAdmin.ts"
  modified:
    - "frontend/src/App.tsx"
    - "frontend/src/layouts/MainLayout.tsx"
decisions:
  - "Admin list page uses same Table + Modal pattern as CredentialsPage.tsx (D-07)"
  - "Sidebar menu added under 运维 section with NotificationOutlined icon"
  - "Announcements query key uses 'admin' suffix to separate from user-facing 'active' query"
metrics:
  duration: 90
  completed: "2026-04-28T09:23:48Z"
  tasks: 5
  files: 5
---

# Phase 13 Plan 04: Announcement Admin Frontend Integration

## One-liner

Admin announcement CRUD page with list + modal pattern, sidebar menu integration.

## Task Summary

| Task | Name | Commit | Files |
|------|------|-------|-------|
| 1 | Create Announcements admin list page | f148bb7 | Announcements/index.tsx |
| 2 | Create AnnouncementModal create/edit form | f36d128 | Announcements/AnnouncementModal.tsx |
| 3 | Create admin hooks for announcements | bc68157 | hooks/useAnnouncementsAdmin.ts |
| 4 | Register /announcements route in App.tsx | 89313e7 | App.tsx |
| 5 | Add sidebar menu item for announcements | 044ec90 | MainLayout.tsx |

## What Was Built

### AnnouncementsPage (admin list page)
- Admin table with columns: priority (Tag), title, startTime, expiredAt, actions (Edit/Delete)
- Pagination with page, pageSize, total (showSizeChanger, showQuickJumper, showTotal)
- Empty state: "暂无公告" / "点击上方按钮创建您的第一条系统公告"
- Delete confirmation dialog per UI spec: `确认删除公告 "{title}"？此操作不可撤销。`
- Success messages: "公告已创建", "公告已更新", "公告已删除"
- Follows CredentialsPage.tsx pattern per D-07

### AnnouncementModal (create/edit form)
- Modal width 520, okText="确定", cancelText="取消"
- Create title: "创建公告", Edit title: "编辑公告"
- Form fields: title (input), content (textarea), priority (select: normal/high/urgent), isPinned (switch), startTime (DatePicker), expiredAt (DatePicker)
- Validation: title required + max 255, content required

### useAnnouncementsAdmin hooks
- `useAnnouncements(page, pageSize)` for paginated admin list
- `useCreateAnnouncement` for creating announcements
- `useUpdateAnnouncement` for updating announcements
- `useDeleteAnnouncement` for deleting announcements
- All mutations invalidate `['announcements']` query key to refresh list

### Route registration
- `/announcements` route registered in App.tsx
- `AnnouncementsPage` imported and rendered at that route

### Sidebar menu
- "系统公告" menu item added under 运维 section
- Uses `NotificationOutlined` icon
- Icon added to `iconMap` as `notifications`

## Verification

| Check | Result |
|-------|--------|
| `export default function AnnouncementsPage` in index.tsx | PASS |
| `AnnouncementModal` imported in index.tsx | PASS |
| `export function AnnouncementModal` in AnnouncementModal.tsx | PASS |
| `创建公告` / `编辑公告` modal titles present | PASS |
| `useAnnouncements` hook exported | PASS |
| `useDeleteAnnouncement` hook exported | PASS |
| `/announcements` route in App.tsx | PASS |
| `系统公告` menu item in MainLayout.tsx | PASS |
| `/announcements` key in fallback menu | PASS |

## Success Criteria Met

1. Announcements/index.tsx: Table with priority tag, title, startTime, expiredAt, Edit/Delete actions - DONE
2. AnnouncementModal.tsx: Form with title, content, priority (select), isPinned (switch), startTime (DatePicker), expiredAt (DatePicker) - DONE
3. Empty state: "暂无公告" / "点击上方按钮创建您的第一条系统公告" - DONE
4. Delete confirmation: `确认删除公告 "{title}"？此操作不可撤销。` - DONE
5. Success messages: "公告已创建", "公告已更新", "公告已删除" - DONE
6. Sidebar: "系统公告" menu item added per D-06 - DONE
7. Route: /announcements registered in App.tsx - DONE

## Deviations from Plan

None - plan executed exactly as written.

## Auth Gates

None.

## Known Stubs

None.

---

## Self-Check: PASSED

All 5 tasks committed, files exist, all verification checks passed.
