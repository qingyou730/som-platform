# Phase 21: Frontend Pagination Hooks + PodListPage - Research

**Researched:** 2026-05-07
**Domain:** React Hooks (TanStack Query v5) + Ant Design Table v6 Pagination
**Confidence:** HIGH

## Summary

Phase 21 implements a reusable `useK8sPaginatedList<T>` hook for cursor-based pagination and upgrades PodListPage from "Load More" button to standard Ant Design Table pagination. The hook manages continue token state internally and accumulates items across page loads. The PodListPage will use Ant Design Table's `pagination` prop with `showTotal` to display "当前显示 N 条，还有 M 条可加载".

**Primary recommendation:** Create `useK8sPaginatedList<T>` as a generic hook in `frontend/src/hooks/` that encapsulates continue token management and item accumulation, then update PodListPage to use this hook with Ant Design Table's built-in pagination display.

---

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Create `useK8sPaginatedList<T>` generic hook (not per-resource hooks)
- **D-02:** Hook internally maintains cumulative items[] array, external caller just reads items
- **D-03:** Ant Design Table `pagination` prop with `{ total, pageSize }` only (no `current`)
- **D-04:** Use Table `showTotal` slot for "当前显示 N 条，还有 M 条可加载"

### Claude's Discretion

- Exact file location within `frontend/src/hooks/`
- How to structure the hook's internal state (useState vs useReducer)
- How to handle edge cases not specified in the contract

### Deferred Ideas (OUT OF SCOPE)

- Phase 22: Other pages (Deployment/Service/ConfigMap/Secret/HPA) pagination
- API client updates for listDeployments etc. to accept pagination options
- Continue token expiration handling (v2)

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| POD-01 | PodListPage 将"加载更多"按钮改为 Ant Design Table 分页控件 | Hook signature defined in UI-SPEC, Ant Design Table pagination prop documented |
| POD-02 | 前端累计加载的所有 items，保持分页状态 | Hook internally accumulates items[], `loadMore()` appends to array |
| POD-03 | 前端显示"当前显示 N 条，还有 M 条可加载" | `showTotal` slot format defined in UI-SPEC and D-04 |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|---------------|
| @tanstack/react-query | 5.99.2 | Data fetching/caching | Project already uses v5, `useQuery` is standard pattern |
| antd | 6.3.6 | Table component with pagination | Project already uses Ant Design v6 |
| React | 19.2.5 | UI framework | Project standard |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| zustand | 5.0.12 | State management | For namespace/cluster selection in PodListPage |

### No New Dependencies
Phase 21 only creates a custom hook and modifies existing components. No new npm packages required.

---

## Architecture Patterns

### Recommended Project Structure
```
frontend/src/
├── hooks/
│   └── useK8sPaginatedList.ts    # NEW: Generic pagination hook
└── pages/Kubernetes/
    └── PodListPage.tsx            # MODIFIED: Use hook + Table pagination
```

### Pattern 1: Generic Pagination Hook with Internal State Accumulation

**What:** `useK8sPaginatedList<T>` manages continue token and accumulates items internally.

**When to use:** All K8s list pages that need cursor-based pagination.

**Hook Contract (from UI-SPEC):**
```typescript
function useK8sPaginatedList<T>(options: {
  queryKey: unknown[];
  queryFn: (continueToken?: string) => Promise<{ items: T[]; continue?: string; remainingItemCount?: number }>;
  enabled?: boolean;
}): {
  items: T[];
  isLoading: boolean;
  isFetching: boolean;
  loadMore: () => void;
  hasMore: boolean;
  remaining: number;
  total: number;
}
```

**State Management:**
| State | Initial | Update |
|-------|---------|--------|
| items[] | [] | Append new items on loadMore |
| continueToken | undefined | Set from API response |
| remaining | 0 | Set from API response.remainingItemCount |
| hasMore | true | continue !== undefined |

**Example implementation approach:**
```typescript
// frontend/src/hooks/useK8sPaginatedList.ts
import { useQuery } from '@tanstack/react-query';

export function useK8sPaginatedList<T>(options: {
  queryKey: unknown[];
  queryFn: (continueToken?: string) => Promise<{ items: T[]; continue?: string; remainingItemCount?: number }>;
  enabled?: boolean;
}) {
  const { queryKey, queryFn, enabled = true } = options;

  const query = useQuery({
    queryKey,
    queryFn,
    enabled,
  });

  // Internal state for accumulated items and continue token
  const [accumulatedItems, setAccumulatedItems] = useState<T[]>([]);
  const [continueToken, setContinueToken] = useState<string | undefined>();

  // When data changes, accumulate items
  // Note: Need to handle initial load vs loadMore carefully
  // Initial load: reset accumulatedItems
  // loadMore: append to accumulatedItems

  return {
    items: accumulatedItems,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    loadMore: () => setContinueToken(query.data?.continue),
    hasMore: !!query.data?.continue,
    remaining: query.data?.remainingItemCount || 0,
    total: accumulatedItems.length + (query.data?.remainingItemCount || 0),
  };
}
```

### Pattern 2: PodListPage with Ant Design Table Pagination

**What:** Replace `pagination={false}` and "Load More" button with `pagination={{ total, pageSize, showTotal }}`.

**When to use:** PodListPage component upgrade.

**Changes from existing PodListPage.tsx:**
| Before | After |
|--------|-------|
| `pagination={false}` | `pagination={{ total, pageSize, showTotal }}` |
| `current` state for continueToken | Managed by hook |
| "加载更多" Button | Removed |
| `data?.items` | `items` from hook |
| No showTotal | `showTotal: (total, range) => \`当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载\`` |

### Anti-Patterns to Avoid

- **Don't manage item accumulation in PodListPage:** The hook handles this per D-02, PodListPage should only read `items` from hook
- **Don't use `current` in pagination config:** Cursor pagination doesn't support jumping to arbitrary pages
- **Don't show total count from API:** K8s API doesn't return total, show cumulative (shown + remaining) instead

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Cursor pagination state management | Custom useState for continue token + items | `useK8sPaginatedList<T>` | Already designed and specified, standard pattern for Phase 22 |
| Pagination display text | Manual text rendering | Ant Design Table `showTotal` slot | Built-in, handles formatting correctly |
| Loading more items | useEffect watching continueToken | Hook's `loadMore()` function | Cleaner, more explicit control |

**Key insight:** Phase 19 established the backend infrastructure (PaginatedResponse[T]), Phase 20 established controller patterns. Phase 21 creates the frontend hook that Phase 22 pages will reuse.

---

## Common Pitfalls

### Pitfall 1: Items Accumulation Logic Errors

**What goes wrong:** Items get duplicated or lost when loading more pages.

**Why it happens:** Confusion between initial load (reset items) and loadMore (append items).

**How to avoid:** The hook should distinguish initial load from subsequent loads:
- Initial load: queryKey changes (namespace change) → reset accumulatedItems
- loadMore: same queryKey, just update continueToken → append to accumulatedItems

**Warning signs:** `queryKey` in PodListPage includes `continueToken` - this is incorrect for accumulation pattern. The queryKey should NOT include continueToken because the hook manages it internally.

### Pitfall 2: TanStack Query Cache Stale Data

**What goes wrong:** Query returns cached data with stale continueToken.

**Why it happens:** `queryKey` includes `continueToken` in current PodListPage implementation.

**How to avoid:** Hook's queryKey should only include stable parameters (clusterId, namespace, filters), NOT continueToken. The continueToken is managed as hook internal state.

### Pitfall 3: Ant Design Table Pagination Props Misuse

**What goes wrong:** Using `current` prop causes confusion since cursor pagination can't jump pages.

**Why it happens:** Developers familiar with offset pagination naturally use `current`.

**How to avoid:** Pagination config only uses `{ total, pageSize, showTotal }` per D-03.

---

## Code Examples

### PodListPage After Upgrade (Key Changes)

```typescript
// frontend/src/pages/Kubernetes/PodListPage.tsx
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';
import { k8sApi, type PodResponse } from '../../api/kubernetes';

const PAGE_SIZE = 20;

export default function PodListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');

  const {
    items,
    isLoading,
    isFetching,
    loadMore,
    hasMore,
    remaining,
    total,
  } = useK8sPaginatedList<PodResponse>({
    queryKey: ['pods', selectedClusterId, selectedNamespace, labelSelector],
    queryFn: (continueToken) =>
      k8sApi.listPods(selectedClusterId!, selectedNamespace, {
        limit: PAGE_SIZE,
        continueToken,
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
  });

  const columns = /* ... same as before ... */;

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Pods</h1>

      {/* Filter Bar - same as before */}
      <div className="mb-4 flex gap-4">
        <Input.Search ... />
      </div>

      {/* Table with pagination */}
      <Table
        columns={columns}
        dataSource={items}
        rowKey="name"
        loading={isLoading || isFetching}
        pagination={{
          total,
          pageSize: PAGE_SIZE,
          showTotal: (total, range) =>
            `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
        }}
      />

      {/* Load More removed - now handled by Table pagination */}
    </div>
  );
}
```

### Ant Design Table showTotal Format

```typescript
// From UI-SPEC copywriting contract
showTotal: (total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`

// Example output: "当前显示 1-20 条，还有 45 条可加载"
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| "加载更多" Button + continueToken in component state | Generic hook + Table pagination | Phase 21 | Reusable pattern, cleaner component |
| pagination={false} | pagination={{ total, pageSize, showTotal }} | Phase 21 | Standard UX, shows remaining count |

**Deprecated/outdated:**
- "加载更多" Button pattern: Replaced by Table built-in pagination

---

## Open Questions

1. **How to handle initial load vs loadMore in hook?**
   - What we know: The queryKey should NOT include continueToken, hook manages it internally
   - What's unclear: How to detect "initial load" vs "loadMore" within the hook
   - Recommendation: Use a separate internal state for continueToken, and useQuery's `data` to track response. Initial load happens when queryKey changes (namespace/filter change). loadMore happens when user clicks "load more" and hook sets continueToken.

2. **How does the hook trigger re-fetch when loadMore is called?**
   - What we know: TanStack Query caches results by queryKey
   - What's unclear: Setting continueToken state won't automatically trigger re-fetch
   - Recommendation: The hook's loadMore should call queryClient.invalidateQueries or use a different mechanism. Or the queryFn should be structured to depend on the continueToken state within the hook.

3. **Should remaining be shown when hasMore is false?**
   - What we know: K8s API returns remainingItemCount only when there are more items
   - What's unclear: Edge case when API doesn't return remaining count
   - Recommendation: Default remaining to 0 when not provided

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies identified - this is a frontend-only code change phase)

---

## Sources

### Primary (HIGH confidence)
- `frontend/src/pages/Kubernetes/PodListPage.tsx` - Current implementation, "Load More" pattern
- `frontend/src/api/kubernetes.ts` - k8sApi.listPods signature with pagination options
- `.planning/phases/21-frontend-pagination-hooks-podlistpage/21-UI-SPEC.md` - Hook contract and component changes
- `.planning/phases/21-frontend-pagination-hooks-podlistpage/21-CONTEXT.md` - D-01 through D-04 locked decisions

### Secondary (MEDIUM confidence)
- `frontend/src/hooks/useScripts.ts` - Existing hook pattern in project
- `services/workload_types.go` - PaginatedResponse[T] type definition

### Tertiary (LOW confidence)
- None

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - All libraries already in use (TanStack Query v5, Ant Design v6)
- Architecture: HIGH - Hook pattern clearly defined in UI-SPEC, follows existing project patterns
- Pitfalls: MEDIUM - Potential issues with queryKey design and TanStack Query cache, but implementation approach seems solid

**Research date:** 2026-05-07
**Valid until:** 2026-06-07 (30 days for stable patterns)
