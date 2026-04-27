# Phase 6: Frontend & Integration - Research

**Researched:** 2026-04-27
**Domain:** React frontend integration with Go/Gin backend
**Confidence:** HIGH

## Summary

Phase 6 integrates all v1.1 backend features (SSH credentials, hosts, scripts, execution engine) into the React frontend. The project already has established patterns: React Router v7 for routing, TanStack Query v5 for data fetching, Ant Design v6 for components, TailwindCSS v4 for styling, and Zustand for state management. The backend APIs are fully implemented with proper JWT authentication.

**Primary recommendation:** Follow the existing UI-SPEC closely, implement pages in this order: Credentials -> Hosts -> Scripts -> Executions (list) -> Execution Detail (with WebSocket). Use TanStack Query hooks for API calls and native WebSocket API for real-time logs.

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** All new pages nested under collapsible "运维" (Operations) parent in sidebar
- **D-02:** Use structured output cards (not terminal emulator) for real-time log display
- **D-03:** Private key credential supports BOTH textarea and file upload
- **D-04:** Radio buttons for serial vs parallel mode selection, default Serial

### Claude's Discretion

- Page layout details within each new page
- Table column choices for list views
- Form field ordering and grouping
- Loading states and error handling patterns
- Empty state designs

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CRED-01/02/03/04 | SSH credential management UI | Backend API endpoints exist, UI-SPEC specifies form/modal patterns |
| HOST-01/02/03/04 | SSH host management UI | Backend API endpoints + test connection endpoints exist |
| SCRIPT-01/02/03 | Script management UI | Backend API endpoints exist, interpreter whitelist enforced server-side |
| EXEC-04 | Execution history (list + detail) | Backend API endpoints exist |
| EXEC-05 | WebSocket real-time logs | coder/websocket + Redis pub/sub already implemented server-side |
| EXEC-06 | Serial/parallel mode selection | Radio buttons with D-04 spec |
| PERM-01/02 | RBAC enforcement | Admin-only submit/cancel enforced server-side via requireAdmin middleware |

## Standard Stack

### Frontend Dependencies (Already Installed)

| Library | Version | Purpose | Source |
|---------|---------|---------|--------|
| React | 19.2.5 | UI framework | package.json |
| react-router-dom | 7.14.1 | Routing | package.json |
| @tanstack/react-query | 5.99.2 | Data fetching/caching | package.json |
| antd | 6.3.6 | Component library | package.json |
| @ant-design/icons | 6.1.1 | Icon library | package.json |
| zustand | 5.0.12 | State management | package.json |
| axios | 1.15.1 | HTTP client | package.json |
| tailwindcss | 4.2.3 | Styling | package.json |

**Verification:** All packages already in frontend/package.json — no new installs needed.

### No Additional Dependencies Required

The phase uses only existing project dependencies. WebSocket uses native `window.WebSocket` API (per UI-SPEC).

## Architecture Patterns

### Recommended Project Structure

```
frontend/src/
├── pages/
│   └── Operations/                    # NEW: Operations section
│       ├── CredentialsPage.tsx        # Credential list + modal
│       ├── HostsPage.tsx             # Host list + modal
│       ├── ScriptsPage.tsx           # Script list + modal
│       ├── ExecutionsPage.tsx        # Execution history list
│       └── ExecutionDetailPage.tsx   # Execution detail + WebSocket
├── hooks/                            # NEW: TanStack Query hooks
│   ├── useCredentials.ts
│   ├── useHosts.ts
│   ├── useScripts.ts
│   ├── useExecutions.ts
│   └── useWebSocket.ts
├── components/operations/            # NEW: Reusable operation components
│   ├── CredentialModal.tsx
│   ├── HostModal.tsx
│   ├── ScriptModal.tsx
│   ├── ExecutionCard.tsx
│   └── OutputViewer.tsx
└── api/                              # Extension of existing
    └── operations.ts                 # NEW: Operation API calls
```

### Pattern 1: TanStack Query Data Fetching Hook

**What:** Custom hooks wrapping `useQuery`/`useMutation` for each entity
**When to use:** For all CRUD operations on credentials, hosts, scripts, executions
**Example:**
```typescript
// hooks/useCredentials.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import type { ApiResponse } from '../types';

export interface Credential {
  id: number;
  name: string;
  type: 'password' | 'private_key';
  username: string;
  createdAt: string;
  updatedAt: string;
}

export function useCredentials() {
  return useQuery({
    queryKey: ['credentials'],
    queryFn: async () => {
      const res = await api.get<ApiResponse<{ items: Credential[]; total: number }>>('/credentials');
      return res.data.data;
    },
  });
}

export function useCreateCredential() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreateCredentialRequest) => {
      await api.post('/credentials', data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['credentials'] });
    },
  });
}
```

### Pattern 2: Form Modal with Ant Design

**What:** Modal containing Form with validation
**When to use:** For add/edit forms of credentials, hosts, scripts
**Example:**
```typescript
// components/operations/CredentialModal.tsx
import { Modal, Form, Input, Radio, Upload, message } from 'antd';
import { useCreateCredential, useUpdateCredential } from '../../hooks/useCredentials';

interface Props {
  open: boolean;
  onClose: () => void;
  editingCredential?: Credential;
}

export function CredentialModal({ open, onClose, editingCredential }: Props) {
  const [form] = Form.useForm();
  const createMutation = useCreateCredential();
  const updateMutation = useUpdateCredential();

  const handleSubmit = async () => {
    const values = await form.validateFields();
    if (editingCredential) {
      await updateMutation.mutateAsync({ id: editingCredential.id, ...values });
    } else {
      await createMutation.mutateAsync(values);
    }
    message.success(editingCredential ? '凭证已更新' : '凭证已创建');
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      title={editingCredential ? '编辑凭证' : '添加凭证'}
    >
      <Form form={form} layout="vertical" initialValues={editingCredential}>
        <Form.Item name="type" label="凭证类型" rules={[{ required: true }]}>
          <Radio.Group>
            <Radio value="password">密码</Radio>
            <Radio value="private_key">私钥</Radio>
          </Radio.Group>
        </Form.Item>
        {/* ... other fields based on type ... */}
      </Form>
    </Modal>
  );
}
```

### Pattern 3: WebSocket Real-time Updates

**What:** Native WebSocket connection for execution output streaming
**When to use:** For execution detail page to display live output
**Example:**
```typescript
// hooks/useWebSocket.ts
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../stores/authStore';

interface OutputMessage {
  type: 'output' | 'status' | 'error' | 'complete';
  hostId?: number;
  hostName?: string;
  data: string;
}

export function useWebSocket(executionId: string, onMessage: (msg: OutputMessage) => void) {
  const wsRef = useRef<WebSocket | null>(null);
  const { accessToken } = useAuthStore();

  useEffect(() => {
    if (!executionId || !accessToken) return;

    const ws = new WebSocket(`ws://${window.location.host}/ws/execution/${executionId}?token=${accessToken}`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data) as OutputMessage;
      onMessage(msg);
    };

    ws.onclose = () => {
      // Reconnection logic with exponential backoff
    };

    return () => ws.close();
  }, [executionId, accessToken, onMessage]);

  return wsRef.current;
}
```

### Pattern 4: Sidebar Navigation Addition

**What:** Add collapsible menu group to MainLayout
**When to use:** For adding the "运维" operations section
**Example:**
```typescript
// In MainLayout.tsx - add to menuItems transformation
const operationsMenu = {
  key: 'operations',
  icon: <ToolOutlined />,
  label: '运维',
  children: [
    { key: '/operations/credentials', label: '凭证管理' },
    { key: '/operations/hosts', label: '主机管理' },
    { key: '/operations/scripts', label: '脚本管理' },
    { key: '/operations/executions', label: '执行历史' },
  ],
};
```

### Pattern 5: Execution Status Cards

**What:** Structured output cards (per UI-SPEC D-02)
**When to use:** For displaying per-host execution results in execution detail page
**Example:**
```typescript
// components/operations/OutputViewer.tsx
import { Card, Tag, Collapse } from 'antd';

interface HostExecutionProps {
  hostId: number;
  hostName: string;
  status: string;
  output: string;
  exitCode?: number;
}

export function HostExecutionCard({ hostId, hostName, status, output, exitCode }: HostExecutionProps) {
  const statusColors = {
    success: 'green',
    failed: 'red',
    running: 'blue',
    pending: 'gray',
  };

  return (
    <Card size="small" className="mb-3">
      <div className="flex items-center justify-between mb-2">
        <span className="font-medium">{hostName}</span>
        <Tag color={statusColors[status] || 'gray'}>{status}</Tag>
      </div>
      {exitCode !== undefined && (
        <div className="text-sm text-gray-500 mb-2">退出码: {exitCode}</div>
      )}
      <Collapse
        items={[{
          key: 'output',
          label: '输出',
          children: <pre className="font-mono text-sm bg-gray-100 p-2 rounded max-h-60 overflow-auto">{output}</pre>,
        }]}
      />
    </Card>
  );
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| HTTP client | Custom fetch wrapper | Existing `client.ts` with axios | Already has auth interceptors, error handling, response unwrapping |
| WebSocket library | socket.io-client or ws | Native `window.WebSocket` | Lighter, sufficient for single endpoint pattern, server uses coder/websocket |
| Data fetching | useEffect + useState | TanStack Query hooks | Caching, loading states, invalidation, refetching all built-in |
| Form validation | Custom validation | Ant Design Form with rules | Integration with validator patterns matching backend |

## Common Pitfalls

### Pitfall 1: TanStack Query Cache Invalidation Missing
**What goes wrong:** List doesn't update after create/edit/delete operations
**Why it happens:** Forgetting to call `queryClient.invalidateQueries()` after mutations
**How to avoid:** Always add `onSuccess: () => queryClient.invalidateQueries({ queryKey: ['entity'] })` to mutations
**Warning signs:** Created item doesn't appear in list, deleted item still shows

### Pitfall 2: WebSocket Token Expiration
**What goes wrong:** WebSocket connection fails after JWT refresh
**Why it happens:** WebSocket stores initial token, doesn't track refresh
**How to avoid:** Pass token as query param (already done), implement reconnect on 401 that re-reads fresh token from store
**Warning signs:** WebSocket closes after ~15 minutes (default JWT timeout)

### Pitfall 3: Form Validation Mismatch with Backend
**What goes wrong:** Form submits successfully but API rejects with validation error
**Why it happens:** Frontend rules don't match backend binding tags (e.g., `min=1,max=64`)
**How to avoid:** Mirror backend validation in Ant Design Form rules. Backend uses: name (1-64 chars), username (1-100 chars), type (password/private_key only)
**Warning signs:** Fields that pass frontend validation get rejected by API

### Pitfall 4: Race Condition in WebSocket Updates
**What goes wrong:** Output cards show mixed/corrupted output from multiple hosts
**Why it happens:** Messages arrive out of order, state update doesn't account for hostId
**How to avoid:** Track messages by hostId in state, append to correct host's output buffer
**Warning signs:** Host A's output appearing in Host B's card, or garbled text

### Pitfall 5: Large Output Not Truncated
**What goes wrong:** Very long execution outputs crash browser/cause lag
**Why it happens:** No limit on stored output string
**How to avoid:** Limit displayed output to last 10KB with "Show more" option, or virtualize with careful DOM recycling
**Warning signs:** Browser tab becomes unresponsive after long-running execution

## Code Examples

### Execution Submission with Mode Selection

```typescript
// Submit execution form
const submitExecution = async (scriptId: number, hostIds: number[], mode: 'serial' | 'parallel') => {
  const res = await api.post('/executions', {
    scriptId,
    hostIds,
    mode,
  });
  return res.data.data.executionId; // Returns immediately with 202
};
```

### Host Connection Test

```typescript
// In HostModal or inline test
const testConnection = async (hostId: number) => {
  setTesting(true);
  try {
    const res = await api.post(`/hosts/${hostId}/test`);
    if (res.data.data.success) {
      message.success('连接成功');
    } else {
      message.error(`连接失败: ${res.data.data.error}`);
    }
  } finally {
    setTesting(false);
  }
};
```

### Execution Status Mapping

```typescript
const statusConfig = {
  pending:   { color: 'default', label: '等待中' },
  running:   { color: 'processing', label: '执行中' },
  success:   { color: 'success', label: '成功' },
  failed:    { color: 'error', label: '失败' },
  partial:   { color: 'warning', label: '部分成功' },
  cancelled: { color: 'default', label: '已取消' },
};
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| REST polling | WebSocket streaming | Phase 5 | Real-time output, no polling |
| Local state for server data | TanStack Query | Phase 2 (monitoring) | Consistent caching, easier refetch |
| class components | Functional components + hooks | Project start | Cleaner code, better TypeScript support |

**No deprecated approaches in this phase scope.**

## Open Questions

1. **Should execution detail page auto-connect WebSocket or require user action?**
   - What we know: UI-SPEC says "real-time updates via WebSocket" but doesn't specify trigger
   - What's unclear: Auto-connect could waste resources if user just wants to view params
   - Recommendation: Auto-connect if status is "running", manual connect button if "pending" or "completed"

2. **Private key file upload — how to handle large files?**
   - What we know: UI-SPEC says use FileReader API
   - What's unclear: No size limit specified for private key files
   - Recommendation: Limit to 16KB (reasonable for SSH private keys), show error if larger

3. **Should script content be editable in place or via modal?**
   - What we know: Script list shows name, interpreter, time only
   - What's unclear: Edit flow for scripts (modal vs separate page)
   - Recommendation: Modal with full form including content textarea (consistent with other entities)

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — phase is purely frontend code using existing project dependencies and existing backend APIs)

## Validation Architecture

> Skip — `workflow.nyquist_validation` is explicitly `false` in .planning/config.json

## Sources

### Primary (HIGH confidence)
- `frontend/package.json` — verified dependencies and versions
- `frontend/src/App.tsx` — verified React Router v7 route structure
- `frontend/src/api/client.ts` — verified axios pattern with interceptors
- `controllers/credential_ctrl.go` — verified API endpoints and request/response formats
- `controllers/host_ctrl.go` — verified API endpoints including test connection
- `controllers/script_ctrl.go` — verified API endpoints
- `controllers/execution_controller.go` — verified API endpoints including 202 response pattern
- `routes/websocket_routes.go` — verified WebSocket endpoint with JWT query param
- `services/websocket_handler.go` — verified OutputMessage format
- `.planning/phases/06-frontend-integration/06-UI-SPEC.md` — verified UI specifications
- `.planning/phases/06-frontend-integration/06-CONTEXT.md` — verified user decisions

### Secondary (MEDIUM confidence)
- Ant Design v6 documentation — Form validation patterns
- TanStack Query v5 documentation — useQuery/useMutation patterns

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all dependencies already in package.json, patterns verified in existing codebase
- Architecture: HIGH — existing patterns (TanStack Query hooks, Modals, Zustand) well established
- Pitfalls: MEDIUM — identified from typical React/TypeScript patterns, not project-specific history

**Research date:** 2026-04-27
**Valid until:** 2026-05-27 (30 days — stable project patterns)
