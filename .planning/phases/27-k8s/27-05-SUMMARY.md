---
phase: 27-k8s
plan: '05'
subsystem: ui
tags: [react, ant-design, react-router, gap-closure]

requires: []
provides:
  - phase: 27-k8s
    provides: K8s UI gap closure — row navigation and error message correction
affects: [27-k8s]

tech-stack:
  added: []
  patterns:
    - "Table onRow 行级别点击处理器用于列表页导航"
    - "错误消息必须准确描述实际用户行为（手动 vs 自动）"

key-files:
  created: []
  modified:
    - frontend/src/pages/Kubernetes/ServiceListPage.tsx
    - frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx

key-decisions:
  - "使用 Table onRow 而非 onCell — 行级别处理器确保整行可点击"
  - "错误消息修正：409 Conflict 后用户必须手动点击刷新，不存在自动重试"

patterns-established: []

requirements-completed: [K8S-01, K8S-02]

duration: 5min
completed: 2026-05-11
---

# Phase 27-k8s: Gap 05 Summary

**ServiceListPage 行点击导航 + DeploymentDetailPage 三处 409 错误消息修正 — 消除 UI 误导性表述**

## Performance

- **Duration:** 5 min
- **Started:** 2026-05-11T06:18:00Z
- **Completed:** 2026-05-11T06:23:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments
- ServiceListPage Table 添加 onRow 行点击导航，指向 ServiceDetailPage
- DeploymentDetailPage 三处 409 Conflict 错误消息修正：移除"已自动重试"误导性表述

## Task Commits

Each task was committed atomically:

1. **Task 1: Gap 1: ServiceListPage 添加行点击导航** - `feat(27-05): ServiceListPage 添加行点击导航到 ServiceDetailPage`
2. **Task 2: Gap 2: DeploymentDetailPage 修正三处误导性错误消息** - `fix(27-05): DeploymentDetailPage 修正三处 409 错误消息`

**Plan metadata:** `docs(27-05): complete gap-closure plan`

## Files Created/Modified
- `frontend/src/pages/Kubernetes/ServiceListPage.tsx` - 添加 useNavigate hook 和 Table onRow 处理器
- `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx` - 修正 scaleMutation/restartMutation/deleteMutation 三处 onError 错误消息

## Decisions Made
- 使用 onRow 而非 onCell — 行级别处理器确保整行任意位置点击均可导航
- 错误消息精确描述用户实际行为（手动刷新），与 D-12 决策（409 时显示手动重试按钮）保持一致

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None

## Next Phase Readiness

Gap closure complete. Phase 27 所有 gap 均已关闭。

---
*Phase: 27-k8s*
*Completed: 2026-05-11*
