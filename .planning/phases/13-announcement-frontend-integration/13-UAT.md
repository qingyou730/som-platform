---
status: complete
phase: 13-announcement-frontend-integration
source:
  - 13-01-SUMMARY.md
  - 13-02-SUMMARY.md
  - 13-03-SUMMARY.md
  - 13-04-SUMMARY.md
started: 2026-04-29T02:05:00Z
updated: 2026-04-29T02:30:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Admin: View Announcement List
expected: Log in as admin. Navigate to 运维 > 系统公告. Table shows columns: priority (colored Tag), title, startTime, expiredAt, actions (Edit/Delete). Pagination controls present. Empty state shows "暂无公告" with create prompt when no announcements exist.
result: pass

### 2. Admin: Create Announcement
expected: Click create button. Modal appears with title "创建公告". Fill form: title (required), content (textarea), priority (select: normal/high/urgent), isPinned (switch), startTime (DatePicker), expiredAt (DatePicker). Submit shows success message "公告已创建" and new announcement appears in list.
result: pass

### 3. Admin: Edit Announcement
expected: Click Edit on an announcement row. Modal appears with title "编辑公告" and pre-filled form. Change title or priority. Submit shows success message "公告已更新" and changes reflected in list.
result: pass

### 4. Admin: Delete Announcement
expected: Click Delete on an announcement row. Confirmation dialog shows: '确认删除公告 "{title}"？此操作不可撤销。'. Click confirm. Success message "公告已删除" appears and announcement removed from list.
result: pass

### 5. User: View Active Announcement Banner on Dashboard
expected: Log in as regular user. Navigate to Dashboard. Below welcome title, announcement banner appears with priority-based left border color: normal=blue, high=orange, urgent=red. Shows title, content truncated to ~100 chars, and priority Tag.
result: pass

### 6. User: Close Normal/High Priority Banner
expected: View a normal or high priority announcement banner. Click X to close. Banner disappears. Call markAsRead API in background. Banner does not reappear on refresh.
result: pass

### 7. User: Urgent Announcement Modal Acknowledgment
expected: View an urgent priority announcement banner (red border). Banner is NOT closable via X button. Clicking banner body opens Modal with title and content. Modal has "已知晓" button. Clicking "已知晓" dismisses modal and marks as read. Banner does not reappear.
result: pass

## Summary

total: 7
passed: 7
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "Admin can navigate to 运维 > 系统公告 to view announcement list"
  status: fixed
  reason: "User reported: 没有系统公告的菜单栏"
  severity: major
  test: 1
  root_cause: "operationsMenu in API success path (line 37-47) missing /announcements item - only fallback/catch path had it"
  artifacts:
    - path: "frontend/src/layouts/MainLayout.tsx"
      issue: "operationsMenu missing '/announcements' in success path children array"
  missing: []
  debug_session: ""

- truth: "Announcement API endpoints return data (not 404)"
  status: fixed
  reason: "User reported: GET /api/v1/announcements returns 404"
  severity: major
  test: 2
  root_cause: "som-server binary was compiled before announcement controller code was added - binary was from 16:29 but code modified at 17:17 same day"
  artifacts:
    - path: "som-server"
      issue: "Outdated binary missing announcement routes"
  missing: []
  debug_session: ""

- truth: "Editing announcement with DatePicker works (no dayjs error)"
  status: fixed
  reason: "User reported: TypeError: getUDayjs(...).isValid is not a function in DatePicker"
  severity: major
  test: 3
  root_cause: "AnnouncementModal used `new Date()` instead of `dayjs()` for DatePicker value - Ant Design v5 DatePicker requires dayjs objects"
  artifacts:
    - path: "frontend/src/pages/Announcements/AnnouncementModal.tsx"
      issue: "form.setFieldsValue used JavaScript Date objects instead of dayjs objects for startTime/expiredAt"
  missing: []
  debug_session: ""

- truth: "AnnouncementBanner Alert has no deprecation warning"
  status: fixed
  reason: "User reported: Warning: `message` is deprecated in Alert component"
  severity: minor
  test: 5
  root_cause: "AnnouncementBanner used `message` prop on Alert component - Ant Design v5 prefers `title` instead"
  artifacts:
    - path: "frontend/src/components/AnnouncementBanner.tsx"
      issue: "Alert components used deprecated `message` prop instead of `title`"
  missing: []
  debug_session: ""
