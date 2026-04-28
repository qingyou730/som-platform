---
phase: 13-announcement-frontend-integration
plan: "01"
subsystem: database
tags: [gorm, announcement, soft-delete, upsert]

# Dependency graph
requires: []
provides:
  - Announcement and UserAnnouncementRead GORM models with soft delete
  - AnnouncementService with CRUD + active announcement query
  - Idempotent MarkAsRead via ON DUPLICATE KEY UPDATE
affects: [phase-13-02, phase-13-03, phase-13-04]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - GORM soft delete via gorm.DeletedAt
    - Composite primaryKey for association table
    - GORM Clauses(clause.OnConflict) for idempotent upsert
    - MySQL FIELD() function for custom priority sorting

key-files:
  created:
    - models/announcement.go
    - models/user_announcement_read.go
    - services/announcement_service.go
  modified:
    - models/init.go

key-decisions:
  - "MarkAsRead uses GORM Clauses(clause.OnConflict) for idempotent upsert - prevents duplicate key errors when user clicks rapidly"
  - "Announcement model uses gorm.DeletedAt for soft delete - GORM automatically filters WHERE deleted_at IS NULL"
  - "Composite primaryKey (user_id, announcement_id) on UserAnnouncementRead ensures per-user read tracking"
  - "Priority sorting via MySQL FIELD() function: urgent > high > normal"

patterns-established:
  - "Pattern: Soft delete via gorm.DeletedAt field - GORM auto-filters deleted records"
  - "Pattern: Idempotent upsert via gorm.Clauses(clause.OnConflict{...})"

requirements-completed: [ANNOUNCEMENT-01, ANNOUNCEMENT-02, ANNOUNCEMENT-03]

# Metrics
duration: 1m 19s
completed: 2026-04-28
---

# Phase 13 Plan 01 Summary

**Announcement data models and service layer: GORM Announcement + UserAnnouncementRead with soft delete, AnnouncementService with idempotent MarkAsRead via ON DUPLICATE KEY UPDATE**

## Performance

- **Duration:** 1m 19s
- **Started:** 2026-04-28T09:14:41Z
- **Completed:** 2026-04-28T09:16:00Z
- **Tasks:** 4
- **Files modified:** 4

## Accomplishments
- Announcement model with all D-08 fields: id, title, content, priority (enum normal/high/urgent), isPinned, startTime, expiredAt, createdBy, createdAt, updatedAt, DeletedAt (soft delete)
- UserAnnouncementRead model per D-09: composite primaryKey (user_id, announcement_id), read_at
- AnnouncementService with List (paginated), GetByID, Create, Update, Delete, GetActiveForUser, MarkAsRead
- MarkAsRead is idempotent via ON DUPLICATE KEY UPDATE (REVIEW FIX: HIGH)

## Task Commits

Each task was committed atomically:

1. **Task 1: Create Announcement model with soft delete** - `4e2e3d4` (feat)
2. **Task 2: Create UserAnnouncementRead model** - `4e2e3d4` (feat)
3. **Task 3: Create AnnouncementService with idempotent MarkAsRead** - `3d2bc8a` (feat)
4. **Task 4: Register models in AutoMigrate** - `c272081` (chore)

## Files Created/Modified
- `models/announcement.go` - Announcement model with soft delete and priority enum
- `models/user_announcement_read.go` - UserAnnouncementRead with composite primaryKey
- `services/announcement_service.go` - AnnouncementService with all CRUD + active query methods
- `models/init.go` - AutoMigrate updated with new models

## Decisions Made

- Fixed import path: `gorm.io/clause` -> `gorm.io/gorm/clause` (Rule 3 - blocking issue)
- MarkAsRead uses ON DUPLICATE KEY UPDATE for idempotency (per REVIEW FIX HIGH)
- Announcement uses gorm.DeletedAt for soft delete (per REVIEW FIX MEDIUM)
- Update clears read records when announcement content changes (per REVIEW FIX MEDIUM)

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

**1. [Rule 3 - Blocking] Wrong import path for GORM clause package**
- **Found during:** Task 3 (AnnouncementService creation)
- **Issue:** `gorm.io/clause` does not exist; correct path is `gorm.io/gorm/clause`
- **Fix:** Changed import from `gorm.io/clause` to `gorm.io/gorm/clause`
- **Files modified:** services/announcement_service.go
- **Verification:** `go build ./...` passes
- **Committed in:** `3d2bc8a` (Task 3 commit)

---

**Total deviations:** 1 auto-fixed (blocking)
**Impact on plan:** Auto-fix resolved build failure. No scope change.

## Next Phase Readiness
- Announcement and UserAnnouncementRead models ready for controller layer (phase-13-02)
- AnnouncementService ready for API endpoints (phase-13-02)
- No blockers

---
*Phase: 13-announcement-frontend-integration*
*Completed: 2026-04-28*
