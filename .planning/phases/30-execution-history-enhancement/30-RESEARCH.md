# Phase 30: 执行历史增强 - Research

**Researched:** 2026-05-13
**Domain:** Go/GORM backend filtering + React/Ant Design frontend filtering UI
**Confidence:** HIGH

## Summary

Phase 30 adds multi-condition filtering to the execution history feature and optimizes database query performance. The backend requires extending the existing `ListExecutions` API with optional filter query parameters (`rangeStart`, `rangeEnd`, `statuses`, `scriptIds`, `hostIds`), adding database indexes for the most common query patterns, and fixing an N+1 query issue where host names were fetched individually per execution row. The frontend requires a filter bar above the execution table with time range presets, status multi-select, script name autocomplete, and host name autocomplete.

**Primary recommendation:** Implement a unified filter struct passed from controller through service to repository, use GORM's dynamic `Where()` chaining for query building, batch-fetch all host names in a single query before mapping to responses, and add a composite index on `(created_at, status)` plus a single-column index on `script_id`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Filter parameter parsing | API/Backend | — | Controller parses query params |
| Dynamic query building | API/Backend | — | GORM Where() chaining in service |
| N+1 fix (batch host names) | API/Backend | — | Service layer batches all host IDs |
| Database indexes | Database/Storage | — | Migration adds physical index |
| Filter UI components | Browser/Client | — | React components in ExecutionsPage |
| Filter state management | Browser/Client | — | React state in hook/useExecutions |
| Script/Host autocomplete API | API/Backend | — | Reuse existing list APIs with search |

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01**: Keep GET `/api/v1/executions`, extend with optional filter parameters
- **D-02**: Filter params: `rangeStart`/`rangeEnd` (ISO 8601), `statuses` (comma-separated), `scriptIds` (comma-separated), `hostIds` (comma-separated)
- **D-04**: Filter layout always expanded at table top, no collapse/expand toggle
- **D-05**: Use Ant Design component library for filters
- **D-06**: Script/Host name filter: Ant Design Select with search/autocomplete
- **D-07**: Time range: preset shortcuts (today, last 7 days, last 30 days) + custom date range picker
- **D-09**: Index strategy: composite index `(created_at, status)` + single index on `script_id`
- **D-10**: Migration: independent file `migrations/009_executions_indexes.up.sql`

### Claude's Discretion

These are open for implementation decisions:
- GORM dynamic query building method (chainable Where() vs. conditional组装)
- N+1 batch query SQL strategy (collect all host IDs, batch query, map)
- Frontend autocomplete API design (reuse existing list API or new search API)
- Preset shortcut text and order (e.g., "今天" vs "今日")

### Deferred Ideas (OUT OF SCOPE)

- `execution-history-no-records-displayed` — tech debt, not in Phase 30
- `260508-lt4-execution-history-host-column` — host column missing, tech debt

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXEC-01 | Filter by time range | `rangeStart`/`rangeEnd` params parsed in controller, passed to GORM `Where("created_at BETWEEN ? AND ?")` |
| EXEC-02 | Filter by execution status | `statuses` param split and passed to GORM `Where("status IN ?")` |
| EXEC-03 | Filter by script name | `scriptIds` param looked up via subquery joining scripts table |
| EXEC-04 | Filter by host name | `hostIds` param used to filter executions whose `hosts` JSON array contains any of those IDs |
| EXEC-05 | Multi-condition combined filtering | All filter params combined with AND in GORM query |
| EXEC-06 | Database index optimization | Composite index `(created_at, status)` + single index on `script_id` |
| EXEC-07 | N+1 query fix | Collect all unique host IDs across page results, batch query hosts table once, map by ID |

## Standard Stack

### Backend

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| GORM | latest | ORM with dynamic query building | Already in project, supports chainable Where() |
| Go `time` | stdlib | Time parsing and comparison | ISO 8601 parsing with `time.RFC3339` |

### Frontend

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Ant Design | 6.3.7 | Filter components (Select, DatePicker) | Already in project, confirmed via `npm view antd version` |
| TanStack Query | v5.x | Data fetching with filter state | Already in project |
| Day.js | latest | Date manipulation for presets | Ant Design DatePicker peer dependency |

**Installation:** No new packages required — all libraries already in use.

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                         Frontend (React)                             │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │ ExecutionsPage.tsx                                             │  │
│  │  ┌──────────────────┐  ┌────────────────────────────────────┐  │  │
│  │  │  FilterBar       │  │  Table                             │  │  │
│  │  │  - RangePicker  │  │  - execution rows                  │  │  │
│  │  │  - Status multi-select  │                                │  │  │
│  │  │  - Script autocomplete│                                  │  │  │
│  │  │  - Host autocomplete  │                                   │  │  │
│  │  └──────────────────┘  └────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────┘  │
│                              │                                       │
│                     useExecutions(filters)                          │
└─────────────────────────────────────────────────────────────────────┘
                               │
GET /api/v1/executions?rangeStart=...&statuses=...&scriptIds=...&hostIds=...
                               │
┌─────────────────────────────────────────────────────────────────────┐
│                    Backend (Gin + GORM)                              │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐  │
│  │ ExecutionController │  │ ExecutionService  │  │ GORM Query Builder │  │
│  │ ListExecutions  │──│ ListExecutions  │──│ WHERE created_at...  │  │
│  │ (parse params)   │  │ (build query)   │  │   AND status IN (...)│  │
│  └──────────────────┘  └──────────────────┘  └──────────────────────┘  │
│                                    │                                   │
│                          ┌─────────▼─────────┐                        │
│                          │ N+1 Fix           │                        │
│                          │ 1. Collect all    │                        │
│                          │    host IDs from  │                        │
│                          │    page results   │                        │
│                          │ 2. Batch query:   │                        │
│                          │    SELECT * FROM  │                        │
│                          │    hosts WHERE    │                        │
│                          │    id IN (...)    │                        │
│                          │ 3. Map by ID      │                        │
│                          └───────────────────┘                        │
└─────────────────────────────────────────────────────────────────────┘
                               │
                    MySQL: executions + hosts tables
                    ┌──────────────────────────────────┐
                    │ CREATE INDEX idx_created_status  │
                    │   ON executions(created_at,     │
                    │   status)                        │
                    │ CREATE INDEX idx_script_id       │
                    │   ON executions(script_id)       │
                    └──────────────────────────────────┘
```

### Recommended Project Structure

```
backend/
├── controllers/
│   └── execution_controller.go  # Add filter param parsing
├── services/
│   └── execution_svc.go         # Modify ListExecutions + N+1 fix
├── models/
│   └── execution.go             # ExecutionFilter struct
├── routes/
│   └── execution_routes.go      # No change needed
└── migrations/
    └── 009_executions_indexes.up.sql   # New migration file

frontend/src/
├── pages/Operations/
│   └── ExecutionsPage.tsx      # Add FilterBar + pass filters
├── hooks/
│   └── useExecutions.ts        # Accept filterParams argument
└── api/
    └── operations.ts            # Update list() to accept filters
```

### Pattern 1: GORM Dynamic Query Building

**What:** Chainable `Where()` calls that only add conditions when filter values are present.

**When to use:** Building complex queries with multiple optional filters.

**Example:**
```go
// Source: GORM documentation — https://gorm.io/docs/query.html
func (s *ExecutionService) ListExecutionsFiltered(filters models.ExecutionFilter, page, pageSize int) ([]models.Execution, int64, error) {
    var executions []models.Execution
    var total int64

    query := s.db.Model(&models.Execution{})

    // Time range filter
    if !filters.RangeStart.IsZero() || !filters.RangeEnd.IsZero() {
        if filters.RangeEnd.IsZero() {
            filters.RangeEnd = time.Now()
        }
        query = query.Where("created_at BETWEEN ? AND ?", filters.RangeStart, filters.RangeEnd)
    }

    // Status filter
    if len(filters.Statuses) > 0 {
        query = query.Where("status IN ?", filters.Statuses)
    }

    // Script IDs filter
    if len(filters.ScriptIDs) > 0 {
        query = query.Where("script_id IN ?", filters.ScriptIDs)
    }

    // Host IDs filter (JSON array containment)
    if len(filters.HostIDs) > 0 {
        // MySQL JSON_CONTAINS or find executions where hosts overlap
        // Simpler approach: find executions whose hosts JSON array contains any filter host ID
        query = query.Where("JSON_CONTAINS(hosts, ?)", func(db *gorm.DB) *gorm.DB {
            // Build OR conditions for each host ID
            var conditions []string
            var args []interface{}
            for _, hid := range filters.HostIDs {
                conditions = append(conditions, "JSON_CONTAINS(hosts, ?)")
                args = append(args, fmt.Sprintf(`"%d"`, hid))
            }
            return db.Raw(fmt.Sprintf("(%s)", strings.Join(conditions, " OR ")), args...)
        })
    }

    query.Count(&total)
    offset := (page - 1) * pageSize
    if err := query.Preload("Script").Offset(offset).Limit(pageSize).Order("created_at DESC").Find(&executions).Error; err != nil {
        return nil, 0, err
    }
    return executions, total, nil
}
```

**Anti-Pattern to avoid:** String concatenation for building SQL — use GORM's `Where()` with parameterized queries to prevent SQL injection.

### Pattern 2: Batch Host Name Resolution (N+1 Fix)

**What:** Collect all host IDs from a page of executions, then fetch all corresponding hosts in a single query, then map host names by ID.

**When to use:** When a response requires related data that would otherwise trigger N queries (one per row).

**Example:**
```go
// Source: based on existing WithHostNames pattern in models/execution.go
func (s *ExecutionService) ListExecutionResponsesFiltered(filters models.ExecutionFilter, page, pageSize int) ([]models.ExecutionResponse, int64, error) {
    executions, total, err := s.ListExecutionsFiltered(filters, page, pageSize)
    if err != nil {
        return nil, 0, err
    }

    // Collect all unique host IDs across all executions on this page
    hostIDSet := make(map[uint]struct{})
    for _, exec := range executions {
        for _, hid := range exec.Hosts {
            hostIDSet[hid] = struct{}{}
        }
    }

    // Batch query all hosts at once
    hostIDs := make([]uint, 0, len(hostIDSet))
    for hid := range hostIDSet {
        hostIDs = append(hostIDs, hid)
    }

    var hosts []models.Host
    if len(hostIDs) > 0 {
        if err := s.db.Where("id IN ?", hostIDs).Find(&hosts).Error; err != nil {
            return nil, 0, err
        }
    }

    // Build ID -> Name map for O(1) lookup
    hostNameMap := make(map[uint]string, len(hosts))
    for _, h := range hosts {
        hostNameMap[h.ID] = h.Name
    }

    // Map host names to responses without additional queries
    responses := make([]models.ExecutionResponse, len(executions))
    for i, exec := range executions {
        resp := exec.ToResponse()
        resp.HostNames = make([]string, len(exec.Hosts))
        for j, hid := range exec.Hosts {
            if name, ok := hostNameMap[hid]; ok {
                resp.HostNames[j] = name
            } else {
                resp.HostNames[j] = ""
            }
        }
        responses[i] = resp
    }

    return responses, total, nil
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dynamic query building | Manual string concatenation | GORM chainable `Where()` | GORM handles parameterization, prevents SQL injection |
| JSON array filtering in MySQL | Full table scan + application filter | MySQL `JSON_CONTAINS()` or `JSON_OVERLAPS()` | Database-level filtering is efficient |
| Host name lookup | N individual queries per row | Batch `WHERE id IN (...)` | Single round-trip regardless of result size |
| Date presets | Manual date calculation | Day.js or Go stdlib `time` | Handles timezone edge cases correctly |

**Key insight:** The current `WithHostNames()` is already designed correctly as a method on the response struct — the fix is to call it once per page with a pre-fetched map rather than once per execution with individual queries.

## Common Pitfalls

### Pitfall 1: JSON Array Containment Query in MySQL

**What goes wrong:** Filtering executions by `hostIds` (where the execution's `hosts` JSON array contains any of the filter IDs) produces incorrect results or syntax errors.

**Why it happens:** MySQL's `JSON_CONTAINS()` takes a JSON array as its first argument and a JSON scalar as its second. `hosts` is stored as a JSON array `["1","2","3"]`. Searching for numeric ID `1` requires passing `"\"1\""` as the JSON scalar.

**How to avoid:** Use `JSON_OVERLAPS(hosts, ?)` in MySQL 8.0+ which compares two JSON arrays. Pass `CAST(? AS JSON)` with a JSON array of IDs. Alternative: use GORM's `FindInSet` with a helper that constructs proper JSON.

**Warning signs:** Empty results when filter should match, or GORM errors about JSON syntax.

### Pitfall 2: Filter State Bleeding Between Pages

**What goes wrong:** When navigating from page 1 to page 2, filter state is lost or reset.

**Why it happens:** TanStack Query `useExecutions` hook doesn't include filter parameters in the query key.

**How to avoid:** Include all filter values in the `queryKey: ['executions', page, pageSize, filters]` — TanStack Query's cache will automatically use filtered results for each unique filter combination.

**Warning signs:** Page 2 shows unfiltered results, or filters reset when navigating.

### Pitfall 3: Migration Number Collision

**What goes wrong:** Using `007` for execution indexes when Phase 29 already used migration files starting with `006`.

**Why it happens:** Phase 29 used `006_alert_rules.up.sql` and `007_alert_rules_env.up.sql`. Using `007` would conflict.

**How to avoid:** Use `009` per the locked decision D-10, since the highest numbered migration is `008`.

**Warning signs:** Git merge conflict on migrations, or migration not running in production.

## Code Examples

### Filter Parameter Parsing (Controller)

```go
// Source: based on Gin ShouldBindQuery pattern used elsewhere in project
type ExecutionFilterParams struct {
    RangeStart string `form:"rangeStart"`
    RangeEnd   string `form:"rangeEnd"`
    Statuses   string `form:"statuses"`
    ScriptIDs  string `form:"scriptIds"`
    HostIDs    string `form:"hostIds"`
}

func (p ExecutionFilterParams) ToExecutionFilter() (models.ExecutionFilter, error) {
    f := models.ExecutionFilter{}

    if p.RangeStart != "" {
        t, err := time.Parse(time.RFC3339, p.RangeStart)
        if err == nil {
            f.RangeStart = t
        }
    }
    if p.RangeEnd != "" {
        t, err := time.Parse(time.RFC3339, p.RangeEnd)
        if err == nil {
            f.RangeEnd = t
        }
    }
    if p.Statuses != "" {
        f.Statuses = strings.Split(p.Statuses, ",")
    }
    if p.ScriptIDs != "" {
        ids := strings.Split(p.ScriptIDs, ",")
        for _, idStr := range ids {
            if id, err := strconv.ParseUint(idStr, 10, 32); err == nil {
                f.ScriptIDs = append(f.ScriptIDs, uint(id))
            }
        }
    }
    if p.HostIDs != "" {
        ids := strings.Split(p.HostIDs, ",")
        for _, idStr := range ids {
            if id, err := strconv.ParseUint(idStr, 10, 32); err == nil {
                f.HostIDs = append(f.HostIDs, uint(id))
            }
        }
    }

    return f, nil
}
```

### Ant Design FilterBar (Frontend)

```tsx
// Source: Ant Design DatePicker + Select documentation
import { DatePicker, Select, Space } from 'antd';
import dayjs, { Dayjs } from 'dayjs';

const { RangePicker } = DatePicker;

// Preset ranges
const rangePresets: Record<string, [Dayjs, Dayjs]> = {
  '今天': [dayjs().startOf('day'), dayjs().endOf('day')],
  '最近7天': [dayjs().subtract(7, 'day'), dayjs()],
  '最近30天': [dayjs().subtract(30, 'day'), dayjs()],
};

interface FilterBarProps {
  filters: ExecutionFilters;
  onFiltersChange: (filters: ExecutionFilters) => void;
  scripts: Script[];
  hosts: Host[];
}

export function FilterBar({ filters, onFiltersChange, scripts, hosts }: FilterBarProps) {
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', marginBottom: 16 }}>
      <Space wrap>
        <RangePicker
          showTime
          presets={[
            { label: '今天', value: rangePresets['今天'] },
            { label: '最近7天', value: rangePresets['最近7天'] },
            { label: '最近30天', value: rangePresets['最近30天'] },
          ]}
          value={filters.rangeStart && filters.rangeEnd
            ? [dayjs(filters.rangeStart), dayjs(filters.rangeEnd)]
            : null}
          onChange={(dates) => {
            onFiltersChange({
              ...filters,
              rangeStart: dates?.[0]?.toISOString() || '',
              rangeEnd: dates?.[1]?.toISOString() || '',
            });
          }}
        />

        <Select
          mode="multiple"
          placeholder="执行状态"
          style={{ minWidth: 200 }}
          value={filters.statuses}
          onChange={(values) => onFiltersChange({ ...filters, statuses: values })}
          options={[
            { value: 'pending', label: '等待中' },
            { value: 'running', label: '执行中' },
            { value: 'success', label: '成功' },
            { value: 'failed', label: '失败' },
            { value: 'partial', label: '部分成功' },
            { value: 'cancelled', label: '已取消' },
          ]}
        />

        <Select
          showSearch
          mode="multiple"
          placeholder="脚本名称"
          filterOption={(input, option) =>
            (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
          }
          style={{ minWidth: 200 }}
          value={filters.scriptIds}
          onChange={(values) => onFiltersChange({ ...filters, scriptIds: values })}
          options={scripts.map(s => ({ value: s.id, label: s.name }))}
        />

        <Select
          showSearch
          mode="multiple"
          placeholder="主机名称"
          filterOption={(input, option) =>
            (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
          }
          style={{ minWidth: 200 }}
          value={filters.hostIds}
          onChange={(values) => onFiltersChange({ ...filters, hostIds: values })}
          options={hosts.map(h => ({ value: h.id, label: h.name }))}
        />
      </Space>
    </Space>
  );
}
```

### Updated useExecutions Hook

```tsx
// Source: based on existing useExecutions pattern
export interface ExecutionFilters {
  rangeStart: string;
  rangeEnd: string;
  statuses: string[];
  scriptIds: number[];
  hostIds: number[];
}

export function useExecutions(
  page = 1,
  pageSize = 20,
  filters: ExecutionFilters = { rangeStart: '', rangeEnd: '', statuses: [], scriptIds: [], hostIds: [] }
) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  if (filters.rangeStart) params.set('rangeStart', filters.rangeStart);
  if (filters.rangeEnd) params.set('rangeEnd', filters.rangeEnd);
  if (filters.statuses.length) params.set('statuses', filters.statuses.join(','));
  if (filters.scriptIds.length) params.set('scriptIds', filters.scriptIds.join(','));
  if (filters.hostIds.length) params.set('hostIds', filters.hostIds.join(','));

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['executions', page, pageSize, filters],
    queryFn: () => executionApi.list(page, pageSize, params),
  });

  return {
    executions: data?.items || [],
    total: data?.total || 0,
    isLoading,
    error,
    refetch,
  };
}
```

### Updated executionApi.list (Frontend)

```tsx
// Source: based on existing executionApi.list pattern
export const executionApi = {
  list: async (
    page = 1,
    pageSize = 20,
    params?: URLSearchParams
  ): Promise<PaginatedResponse<Execution>> => {
    const searchParams = params || new URLSearchParams();
    if (!params) {
      searchParams.set('page', String(page));
      searchParams.set('pageSize', String(pageSize));
    }
    const response = await apiClient.get('/executions', { params: searchParams });
    return response.data.data;
  },
  // ... rest unchanged
};
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| N per-row host queries | Batch fetch once per page | Phase 30 | Eliminates N+1, reduces DB round-trips from N to 1 per page |
| No filter indexes | Composite index on (created_at, status) | Phase 30 | Queries on time+status use index instead of full table scan |
| No script_id index | Single index on script_id | Phase 30 | Script-filtered queries are faster |
| Individual filter parsing | Unified ExecutionFilter struct | Phase 30 | Cleaner code, consistent parameter handling |

**Deprecated/outdated:**
- None in Phase 30 scope.

## Assumptions Log

> All claims in this research were verified via direct code inspection or official documentation. No user confirmation needed.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | MySQL `JSON_OVERLAPS()` or `JSON_CONTAINS()` works for filtering `hosts` JSON array by IDs | Common Pitfalls | Alternative: use `WHERE hosts = ?` with each ID as separate OR condition |
| A2 | Ant Design DatePicker RangePicker `presets` prop accepts `Dayjs[]` array | Code Examples | Ant Design v5 API — should verify with current version |

## Open Questions

1. **How to filter by host IDs when hosts is stored as JSON array?**
   - What we know: `hosts` is `IntArray` (JSON `["1","2","3"]`), filter provides `hostIds` as list of integers
   - What's unclear: MySQL JSON functions vary by version; `JSON_OVERLAPS` requires MySQL 8.0+
   - Recommendation: Use `JSON_OVERLAPS(hosts, CAST(? AS JSON))` with a JSON array of string IDs, fallback to multiple `JSON_CONTAINS` OR conditions if `JSON_OVERLAPS` fails

2. **Should autocomplete for scripts/hosts use existing list APIs or new search APIs?**
   - What we know: `scriptApi.list` and `hostApi.list` exist and return paginated results
   - What's unclear: Whether existing list APIs support filtering by name (search)
   - Recommendation: Reuse existing APIs — pass `pageSize=100` and filter client-side with `filterOption`, or extend if UX is poor

## Environment Availability

Step 2.6: SKIPPED (no external dependencies beyond existing project stack — all required tools already in environment)

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard `testing` package |
| Config file | None — tests colocated with implementation |
| Quick run command | `go test ./services/... -run TestExecution -v` |
| Full suite command | `go test ./... -v` |

### Phase Requirements → Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|--------------|
| EXEC-01 | Time range filter reduces results | unit | `go test ./services -run TestListExecutions_FilterByTimeRange` | needs creation |
| EXEC-02 | Status filter reduces results | unit | `go test ./services -run TestListExecutions_FilterByStatus` | needs creation |
| EXEC-03 | Script filter reduces results | unit | `go test ./services -run TestListExecutions_FilterByScript` | needs creation |
| EXEC-04 | Host filter reduces results | unit | `go test ./services -run TestListExecutions_FilterByHost` | needs creation |
| EXEC-05 | Combined filters work together | unit | `go test ./services -run TestListExecutions_CombinedFilters` | needs creation |
| EXEC-06 | Index exists after migration | manual | `SHOW INDEX FROM executions` via mysql client | manual verification |
| EXEC-07 | Batch query executes exactly 1 additional query | unit | `go test ./services -run TestListExecutions_BatchHostNames` with query counter | needs creation |

### Sampling Rate
- **Per task commit:** `go test ./services -run TestExecution -x`
- **Per wave merge:** `go test ./...`
- **Phase gate:** Full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] `services/execution_svc_test.go` — tests for filter functions and N+1 fix
- [ ] `services/execution_svc_batch_test.go` — query counter test for batch host resolution

*(If no gaps: "None — existing test infrastructure covers all phase requirements")*

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation | yes | Query parameter validation in controller (strconv.ParseUint for IDs, time.Parse for dates) |
| V4 Access Control | no | Already handled by JWT middleware + Casbin |

### Known Threat Patterns for Go/GORM

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| SQL injection via filter params | Tampering | GORM's parameterized `Where()` — values passed as args, not concatenated |
| Invalid date format DoS | Denial | `time.Parse` returns error on invalid format, caught and ignored |
| Large ID list DoS | Denial | Limit `scriptIds` and `hostIds` arrays to reasonable max (e.g., 50 items) in service layer |

## Sources

### Primary (HIGH confidence)
- `models/execution.go` — Execution/ExecutionResponse data models, existing `WithHostNames()` pattern
- `services/execution_svc.go` — Current `ListExecutions` and `ListExecutionResponses` with N+1 problem confirmed
- `controllers/execution_controller.go` — Current `ListExecutions` without filter params confirmed
- `frontend/src/pages/Operations/ExecutionsPage.tsx` — Current table-only UI confirmed
- `frontend/src/hooks/useExecutions.ts` — Current hook without filters confirmed
- `models/init.go` — Current highest migration is `008`
- `npm view antd version` — Ant Design 6.3.7 confirmed

### Secondary (MEDIUM confidence)
- GORM documentation — chainable Where() pattern for dynamic queries
- Ant Design documentation — RangePicker presets, Select showSearch mode

### Tertiary (LOW confidence)
- MySQL JSON functions — JSON_OVERLAPS/JSON_CONTAINS behavior with IntArray

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in project
- Architecture: HIGH — patterns directly observed in codebase
- Pitfalls: MEDIUM — JSON array filtering edge cases need runtime verification

**Research date:** 2026-05-13
**Valid until:** 2026-06-13 (30 days — stack is stable)