# Phase 6: Frontend & Integration - Context

**Gathered:** 2026-04-23
**Status:** Ready for planning

<domain>
## Phase Boundary

前端 UI 集成，提供完整的自动化运维操作界面。将 v1.1 所有后端功能（凭证、主机、脚本、执行）集成到前端 UI，实现端到端的运维自动化体验。

**What this phase delivers:**
- SSH 凭证管理 UI（添加/编辑/删除密码和私钥凭证）
- SSH 主机管理 UI（添加/编辑/删除，关联凭证，测试连接）
- 脚本管理 UI（上传/编辑/删除，选择解释器）
- 执行提交 UI（选择脚本+目标主机，选择串行/并行模式）
- 执行历史列表和详情
- WebSocket 实时日志查看器

</domain>

<decisions>
## Implementation Decisions

### Navigation Structure
- **D-01:** All new pages (Credentials, Hosts, Scripts, Executions) nested under collapsible "运维" (Operations) parent in sidebar
- Sub-items: 凭证管理, 主机管理, 脚本管理, 执行历史
- Pattern: Similar to existing "监控" parent with AlertList under it

### Real-time Log Display
- **D-02:** Use structured output cards (not terminal emulator)
- Each host shows: output, exit code, status, collapsible sections
- Cards update in real-time via WebSocket
- No ANSI color support needed — plain text output
- Pattern: Similar to existing alert cards in Monitoring pages

### Credential Input
- **D-03:** Private key credential supports BOTH textarea and file upload
- Textarea: Large monospace textarea for pasting .pem content
- File upload: Accept .pem/.key files, read content, store encrypted
- Both methods produce the same encrypted storage result

### Execution Mode UI
- **D-04:** Radio buttons for serial vs parallel mode selection
- Options: "串行执行" (Serial) and "并行执行" (Parallel)
- Default: Serial (safer default)
- Clear labeling so non-technical users understand the difference

### Claude's Discretion
- Page layout details within each new page
- Table column choices for list views
- Form field ordering and grouping
- Loading states and error handling patterns
- Empty state designs

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Frontend Stack
- `frontend/src/App.tsx` — React Router setup, existing route structure
- `frontend/src/pages/Monitoring/index.tsx` — Example page with cards layout
- `frontend/src/pages/Monitoring/components/MetricCard.tsx` — Example card component
- `frontend/src/api/client.ts` — API client pattern
- `frontend/src/components/ProtectedRoute.tsx` — Auth-protected route pattern

### Backend APIs
- `controllers/credential_controller.go` — Credential CRUD endpoints
- `controllers/host_controller.go` — Host CRUD endpoints
- `controllers/script_controller.go` — Script CRUD endpoints
- `controllers/execution_controller.go` — Execution submission + history endpoints
- `routes/websocket_routes.go` — WebSocket endpoint (JWT auth from query param ?token=xxx)

### Models & Services
- `models/credential.go` — Credential model (type: password/private_key)
- `models/host.go` — Host model with credential association
- `models/script.go` — Script model with interpreter field
- `models/execution.go` — Execution + HostExecution models
- `services/execution_worker.go` — executeSerial, executeParallel, publishOutput
- `services/pubsub_service.go` — Redis pub/sub for WebSocket streaming

### Config
- `config/config.go` — SSH.MaxConcurrency setting

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `MetricCard` component: Reusable card pattern for displaying metrics/status
- `GrafanaPanel` component: Embedded iframe pattern
- Ant Design components: Select, Table, Form, Modal, Tag, Button
- Existing API client in `client.ts` with axios interceptors

### Established Patterns
- TanStack Query for data fetching with `useQuery`/`useMutation`
- Zustand stores in `stores/` directory
- TailwindCSS for styling + Ant Design components
- camelCase for variables/functions, PascalCase for components
- camelCase API field names (from Go backend)

### Integration Points
- Sidebar navigation in `layouts/MainLayout.tsx`
- Route registration in `App.tsx`
- WebSocket connects to `/ws/execution/:executionId?token=xxx`
- JWT token passed via query param for WebSocket auth

</codebase_context>

<specifics>
## Specific Ideas

- Execution history: Show list with pagination, columns: 执行时间, 脚本名, 目标主机数, 状态, 操作(查看详情)
- Execution detail: Show execution params (script, hosts, mode), per-host results with output
- Host connection test: Show spinner during test, then green checkmark or red X
- Credential list: Show name, type (密码/私钥), username, 创建时间
- Script list: Show name, interpreter, 创建时间

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 06-frontend-integration*
*Context gathered: 2026-04-23*
