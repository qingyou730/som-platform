---
phase: "28"
plan: "02"
subsystem: frontend
tags:
  - dashboard
  - tanstack-query
  - frontend
  - phase-28
dependency_graph:
  requires:
    - "28-01"
  provides:
    - DASH-01
    - DASH-07
    - DASH-08
  affects:
    - frontend/src/pages/DashboardPage.tsx
    - frontend/src/api/dashboard.ts
tech_stack:
  added:
    - "@tanstack/react-query (existing dependency)"
  patterns:
    - TanStack Query useQuery with refetchInterval
    - Ant Design Skeleton loading state
    - TailwindCSS responsive grid
key_files:
  created:
    - frontend/src/api/dashboard.ts
  modified:
    - frontend/src/pages/DashboardPage.tsx
decisions:
  - "Dashboard API uses independent endpoints per metric (online-users, active-roles, execution-stats, monitoring-nodes)"
  - "TanStack Query config: refetchInterval 60000, staleTime 30000, retry 2"
  - "Skeleton loading state per card instead of global loading"
  - "TailwindCSS grid replaces Ant Design Row/Col for responsive layout"
metrics:
  duration: "~5 minutes"
  completed_date: "2026-05-11"
  tasks: 2/2
  files: 2
---

# Phase 28 Plan 02: Dashboard 仪表盘前端集成 Summary

## One-liner

TanStack Query 驱动的仪表盘 4 卡片前端集成，实时每 60 秒轮询后端 API。

## Completed Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Create dashboard API client | 90453bd | frontend/src/api/dashboard.ts |
| 2 | Update DashboardPage with TanStack Query | 54692ba | frontend/src/pages/DashboardPage.tsx |

## What Was Built

### Task 1: dashboard.ts API client

创建 `frontend/src/api/dashboard.ts`，包含 4 个 API 函数：

- `getOnlineUsers()` -> `Promise<number>`
- `getActiveRoles()` -> `Promise<number>`
- `getMonitoringNodes()` -> `Promise<number>`
- `getExecutionStats()` -> `Promise<{ total: number; successRate: number }>`

每个函数从 `{code, message, data}` 响应格式中解包 `response.data.data`。

### Task 2: DashboardPage.tsx TanStack Query 集成

更新 `frontend/src/pages/DashboardPage.tsx`：

- 4 个独立 `useQuery` 调用，每个对应一个后端 metric
- `refetchInterval: 60000`（每分钟轮询）
- 每个卡片独立 `Skeleton` 加载状态
- 执行统计卡片显示 `total` 和 `successRate.toFixed(1)%`
- 第三卡片标题从 "审计日志" 改为 "今日执行"
- 使用 `PlayCircleOutlined` 替代 `FileTextOutlined`
- TailwindCSS 响应式网格：`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`

## Deviations from Plan

None - plan executed exactly as written.

## Commits

- `90453bd` feat(phase-28): add dashboard API client with 4 endpoint functions
- `54692ba` feat(phase-28): integrate DashboardPage with TanStack Query and real API

## Verification Results

| Check | Result |
|-------|--------|
| `grep -c "getOnlineUsers\\|getActiveRoles\\|getMonitoringNodes\\|getExecutionStats" dashboard.ts` | 4 |
| `grep -c "useQuery.*dashboard\\|refetchInterval.*60000" DashboardPage.tsx` | 4 |
| `grep "今日执行" DashboardPage.tsx` | found |
| `grep -c "Skeleton" DashboardPage.tsx` | 5 |

## Post-Completion Enhancement (2026-05-11)

Additional features added after initial plan completion:

### Detail Modals for Dashboard Cards

用户反馈"活跃角色"和"今日执行"卡片需要点击查看详情，与"在线用户"保持一致。

**Changes:**

| File | Change |
|------|--------|
| `backend/services/dashboard_svc.go` | Added `GetOnlineUsersList`, `GetActiveRolesList`, `GetExecutionsList` methods |
| `backend/controllers/dashboard_controller.go` | Added `GetOnlineUsersList`, `GetActiveRolesList`, `GetExecutionsList` handlers |
| `backend/routes/dashboard_routes.go` | Added `/online-users-list`, `/active-roles-list`, `/executions-list` routes |
| `frontend/src/api/dashboard.ts` | Added `getOnlineUsersList`, `getActiveRolesList`, `getExecutionsList` APIs |
| `frontend/src/pages/DashboardPage.tsx` | Added 3 Modal components with Table display and refresh buttons |

**Features Added:**
- 在线用户详情弹窗：用户名、邮箱、角色、最后活跃时间
- 活跃角色详情弹窗：角色名称、操作次数
- 今日执行详情弹窗：脚本名、状态(彩色标签)、触发者、开始时间、耗时
- 每个弹窗都有刷新按钮支持手动刷新数据

**Commit:** `eea7c00` fix(phase-28): add error handling to dashboard API functions

## Self-Check: PASSED

All verifications passed. Files created and modified match plan requirements.
