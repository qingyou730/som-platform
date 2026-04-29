# Pitfalls Research: SOM-Platform

**Domain:** 公司级运维自动化统一入口平台
**Researched:** 2026-04-21 (general), 2026-04-22 (SSH/script execution), 2026-04-27 (K8s multi-cluster), 2026-04-28 (User Management v1.3)
**Confidence:** MEDIUM

## Critical Pitfalls

### Pitfall 1: 集成层过度工程化
**What:** 初期就试图构建通用集成框架，反而每新增一个集成更难
**Prevention:** 简单优先，每个工具独立对接，第3个以上集成出现重复模式时才抽象
**Phase:** Phase 1 必须明确"简单优先"原则

### Pitfall 2: RBAC 权限模型设计过晚
**What:** 先实现功能再加权限，后期大量改造
**Prevention:** Phase 1 就设计基础RBAC，每个API从第一天就挂鉴权中间件
**Phase:** Phase 1 必须包含基础RBAC

### Pitfall 3: 自动化操作缺乏安全护栏
**What:** "一键触发"没有安全保护，平台变成"一键搞崩生产环境"
**Prevention:** 所有操作必须有确认、审批、审计三重保护
**Phase:** Phase 2 实现自动化触发时必须包含安全机制

### Pitfall 4: 外部服务故障级联
**What:** Jenkins/Prometheus/企微故障拖垮整个平台
**Prevention:** 每个外部调用必须有超时，引入熔断器，前端独立加载
**Phase:** Phase 1 基础架构必须包含超时和降级策略

### Pitfall 5: 实时数据推送的连接风暴
**What:** 50-200用户WebSocket连接数和推送频率导致资源耗尽
**Prevention:** 后端聚合推送，考虑SSE替代，推送频率控制(5-10秒更新)
**Phase:** Phase 2 实现监控看板时必须考虑连接管理

---

## Critical Pitfalls: User Management & Registration Approval (v1.3)

### Pitfall 23: Pending Users Bypass Authorization Checks

**What goes wrong:**
A user with "pending" or "awaiting_approval" status can still receive a JWT and access protected resources. The registration endpoint issues a valid token even before admin approval, or the user status is never checked during authorization.

**Why it happens:**
- Registration endpoint issues JWT immediately after user creation, before approval
- Casbin enforcer only checks role/permission but not user status field
- Middleware checks "is authenticated" but not "is approved"

**How to avoid:**
- Do NOT issue JWT on registration — only after approval
- Add `user_status` field to JWT claims, check it in auth middleware
- In Casbin middleware, add custom check: `user.Status == "active"` before allowing access
- Create separate auth middleware variant for endpoints that should work for pending users (registration status check only)

**Warning signs:**
- New users appear in Casbin policy dump before approval
- User can call "me" or profile endpoints before approval email
- No distinction in token issuance between pending and active users

**Phase to address:**
Phase 1 (Auth Models & Middleware) — Must be resolved in the foundational layer before any user-facing feature is built.

---

### Pitfall 24: Casbin Policy Cache Not Invalidated on Role Change

**What goes wrong:**
When an admin changes a user's role, the permission change does not take effect immediately. Users continue to have old permissions until the Casbin enforcer is reloaded (which often requires restart or manual reload).

**Why it happens:**
- Casbin by default loads policies into memory and caches them
- Calling `e.EnableCache(true)` (default) means changes are not picked up
- Role update writes to database but does not trigger `e.LoadPolicy()`
- No publish-subscribe mechanism to notify enforcer of changes

**How to avoid:**
- After any role/permission change, call `e.LoadPolicy()` or use `e.InvalidateCache()`
- Alternatively, use Casbin's watcher feature with database-backed notifier
- For high-scale: use `e.UpdateRole()` / `e.UpdatePermissions()` for granular updates without full reload
- Wrap role assignment in a service function that always invalidates cache

**Warning signs:**
- Users report "I was given admin but still can't access X"
- Role changes require app restart to take effect
- Policy dump shows old roles until restart

**Phase to address:**
Phase 1 (Auth Models & Middleware) — Auth layer must handle cache invalidation correctly from the start.

---

### Pitfall 25: Long-Lived JWT Without Refresh Token Rotation

**What goes wrong:**
With 24-hour JWT sessions, if a token is compromised (XSS, logging, network interception), the attacker has up to 24 hours of access. Standard JWT is stateless — you cannot revoke it without a blacklist or short-lived tokens.

**Why it happens:**
- 24h JWT is issued, no refresh token mechanism exists
- Token cannot be invalidated server-side (stateless nature)
- If compromised, must wait for natural expiration
- No "logout everywhere" functionality

**How to avoid:**
- Implement refresh token pattern: short-lived access token (15-30min) + long-lived refresh token (24h)
- Store refresh tokens in Redis with TTL, allow revocation
- On refresh, issue new access token + rotate refresh token
- Include `jti` (JWT ID) in token for potential blacklist checking
- For 24h session requirement: use refresh token stored in httpOnly cookie, not a 24h JWT

**Warning signs:**
- JWT expiry set to 24h with no refresh mechanism
- No Redis storage of issued tokens
- No logout endpoint or "revoke all sessions" for admin

**Phase to address:**
Phase 1 (Auth Models & Middleware) — The 24h session requirement needs proper refresh token architecture, not just longer JWT expiry.

---

### Pitfall 26: IDOR in User Management Endpoints

**What goes wrong:**
Admin can manipulate other users' roles or data by changing IDs in API requests (e.g., `PUT /users/123/role` where 123 is another user's ID). Also: non-admin can access `/users` list or `/users/:id` details.

**Why it happens:**
- Endpoints check "is admin" but not "is modifying self vs. others"
- No ownership verification on user modification endpoints
- User list endpoint returns all users without proper admin verification
- Sequential ID enumeration allows browsing all users

**How to avoid:**
- All user management endpoints require `IsAdmin()` check in middleware
- Use authenticated user's ID from JWT, not from request body
- For role changes: validate target user exists and is not the current admin (prevent self-demotion issues)
- Add audit log for all user modifications: who changed what for whom and when

**Warning signs:**
- `userId` comes from request body/path without validation against current user
- No audit logging on role changes
- User list includes password hashes or sensitive internal data

**Phase to address:**
Phase 2 (User Management API) — All user endpoints need proper authorization checks.

---

### Pitfall 27: Race Condition in Multi-Admin Approval

**What goes wrong:**
Two admins simultaneously approve the same pending user, causing duplicate notifications, duplicate role assignments, or inconsistent state. Or: one admin approves while another rejects simultaneously.

**Why it happens:**
- No optimistic locking on user status field
- Approval is read-modify-write without transaction
- No "check if already processed" before acting

**How to avoid:**
- Use database transaction with `SELECT ... FOR UPDATE` for status changes
- Check `status = 'pending'` before approving — if not pending, return error
- Add unique constraint on pending operations if applicable
- Return idempotent response: "already approved" instead of error if duplicate request

**Warning signs:**
- User gets multiple approval emails
- Role assigned twice (may cause duplicate entries)
- Approval timestamp differs from what's displayed

**Phase to address:**
Phase 2 (User Management API) — Database operations must be transactional.

---

### Pitfall 28: JWT Claims Not Updated After Role/Status Change

**What goes wrong:**
After an admin approves a user or changes their role, the user must log out and log back in for changes to take effect. Their existing JWT still contains old claims until expiration.

**Why it happens:**
- JWT is stateless and immutable after issuance
- Role change updates database but not any existing tokens
- No mechanism to force re-issuance of tokens on role change

**How to avoid:**
- Design for eventual consistency: changes take effect on next login
- If immediate effect required: implement token blacklist/checker middleware that queries user status on each request
- For admin actions: require re-authentication for sensitive operations post-role-change
- Clear communication to users: "role change takes effect on next login"

**Warning signs:**
- Users complain "I was approved but still can't login"
- Admin changes role but user still has old permissions
- Feature flags/permissions based on stale JWT claims

**Phase to address:**
Phase 1 (Auth Models & Middleware) — Must be communicated and documented as known behavior, or mitigated with live-checking middleware.

---

### Pitfall 29: JWT Stored in localStorage (XSS Risk)

**What goes wrong:**
JWT access token stored in localStorage can be stolen via cross-site scripting (XSS) attacks, giving attackers long-term access (up to 24h).

**Why it happens:**
- Frontend chooses localStorage for convenience (persists across page reloads)
- HttpOnly cookies not used for JWT storage
- XSS vulnerability elsewhere in application exposes stored tokens

**How to avoid:**
- Store JWT in httpOnly cookie (not accessible to JavaScript)
- Use `Secure` flag so cookie only sent over HTTPS
- Use `SameSite=Strict` or `SameSite=Lax` to prevent CSRF
- Keep access token short-lived (15-30 min), refresh token in httpOnly cookie

**Warning signs:**
- JWT retrieved via `localStorage.getItem()` in frontend code
- No `httpOnly` flag on cookie设置
- XSS payloads being tested against the application

**Phase to address:**
Phase 1 (Auth Middleware) — Token storage is a foundational security decision.

---

### Pitfall 30: No Rate Limiting on Registration Endpoint

**What goes wrong:**
Attacker automates fake account registrations, flooding the pending queue and potentially using valid emails for phishing.

**Why it happens:**
- No per-IP registration limits
- No CAPTCHA or similar anti-automation measure
- No email verification before pending status

**How to avoid:**
- Implement rate limiting: 5 registrations per IP per hour
- Add email verification step before user enters pending state
- Consider CAPTCHA for registration form
- Log and monitor registration attempts for anomalies

**Warning signs:**
- Sudden spike in pending users
- Registration endpoint responds very fast (no validation)
- No email verification step

**Phase to address:**
Phase 1 (Registration API) — Anti-abuse measures should be in from the start.

---

### Pitfall 31: Missing Audit Log for User Management Actions

**What goes wrong:**
When user roles are changed or accounts are disabled, there is no record of who made the change, when, and why. Makes compliance and debugging impossible.

**Why it happens:**
- Audit logging seen as "nice to have" not core feature
- No dedicated audit log table or service
- Changes made directly in database without going through API

**How to avoid:**
- Every user mutation (create, approve, reject, role change, disable) must be logged
- Log format: `timestamp, actor_id, action, target_user_id, old_value, new_value, reason`
- Store in append-only audit log table (not modifiable by application)
- Consider separate audit database for security

**Warning signs:**
- No audit logging code in user management handlers
- Changes not visible in any log
- Admin disputes about who made a change

**Phase to address:**
Phase 2 (User Management API) — Must have audit logging before admin dashboard goes live.

---

### Pitfall 32: Approval Token Predictability or Reuse

**What goes wrong:**
Approval tokens (if using email link pattern) are predictable, expired, or can be reused, allowing unauthorized approval or approval after rejection.

**Why it happens:**
- Using sequential IDs or weak random generation for tokens
- Token never expires or expiration not checked
- No "used" status tracked after approval

**How to avoid:**
- Use cryptographically random tokens (32+ bytes, base64url encoded)
- Set 24-48 hour expiration on approval tokens
- Store token hash in database, mark as used after approval
- Reject if token already used or expired

**Warning signs:**
- Approval tokens as sequential numbers
- No expiration on approval links
- Token can be reused after approval

**Phase to address:**
Phase 1 (Registration Flow) — Token security is foundational.

---

## Critical Pitfalls: SSH/Script Execution (v1.1)

### Pitfall 6: Reversible Encryption for SSH Credentials

**What goes wrong:**
SSH credentials (passwords and private keys) are stored encrypted but the encryption key is static or missing proper key management. If the database is compromised, all credentials can be decrypted.

**Why it happens:**
- Confusing bcrypt (one-way hash) with encryption (reversible)
- Storing encryption key in source code or config file without rotation
- Logging decrypted credentials during debugging
- Not separating encryption key from application secrets

**How to avoid:**
- Use AES-256-GCM for SSH credential encryption (provides authentication + encryption)
- Store encryption key in Kubernetes Secret, NOT in ConfigMap or source code
- Implement envelope encryption: encrypt credential with data key, encrypt data key with master key
- NEVER log decrypted credentials

```go
// Proper credential encryption pattern
type SSHCredential struct {
    EncryptedData []byte // AES-256-GCM encrypted
    KeyID         string // Reference to which key encrypted this
    Nonce         []byte  // GCM nonce
}
```

**Warning signs:**
- Credentials visible in logs (grep for "password", "privatekey", "BEGIN RSA")
- Same encryption key used for all credentials
- No key rotation mechanism exists
- Encryption key committed to git

**Phase to address:**
Phase 3 (Backend) - SSH credential storage implementation

---

### Pitfall 7: SSH Session Goroutine Leak

**What goes wrong:**
Long-running SSH commands or unresponsive hosts cause goroutines to block indefinitely, accumulating until the server runs out of goroutine slots.

**Why it happens:**
- SSH session `Wait()` blocks forever on network issues
- No timeout on SSH client configuration
- Not using Go context for cancellation
- Forgetting to close SSH client after session completes

**How to avoid:**
- Always set `Timeout` on SSH client config
- Use context with deadline for all SSH operations
- Close SSH client in `defer` immediately after creating session
- Implement connection pooling with max connection limits

```go
// Safe SSH session with timeout
func executeSSH(ctx context.Context, host string, cmd string) ([]byte, error) {
    client, err := ssh.Dial("tcp", host+":22", &ssh.ClientConfig{
        Timeout: 30 * time.Second,
        // ... auth config
    })
    if err != nil {
        return nil, err
    }
    defer client.Close()

    session, err := client.NewSession()
    if err != nil {
        return nil, err
    }
    defer session.Close()

    return session.CombinedOutputWithContext(ctx, cmd)
}
```

**Warning signs:**
- Goroutine count grows continuously
- SSH connections in `established` state but not closing
- "too many open files" errors

**Phase to address:**
Phase 3 (Backend) - SSH connection pooling and timeout handling

---

### Pitfall 8: WebSocket Connection Leak on Disconnect

**What goes wrong:**
When WebSocket connection drops (network issue, client crash, user closes tab), the server-side goroutine and associated resources are not cleaned up, causing memory leaks and orphaned execution streams.

**Why it happens:**
- Only closing connection in happy path
- Not handling `CloseNotify()` from HTTP context
- Missing ping/pong heartbeat to detect dead connections
- Execution goroutines started without tracking them for cleanup

**How to avoid:**
- Always handle HTTP context cancellation
- Implement WebSocket ping/pong heartbeat (every 30s)
- Track all active executions per connection and clean up on disconnect
- Use channel-based cleanup, not just defer

```go
// Proper WebSocket cleanup
func handleExecutionWS(c *gin.Context) {
    conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
    if err != nil {
        return
    }
    defer func() {
        conn.Close()
        for _, cancel := range connectionExecutions[conn] {
            cancel()
        }
    }()

    go func() {
        <-c.Request.Context().Done()
        conn.Close()
    }()
}
```

**Warning signs:**
- WebSocket goroutines not decreasing after clients disconnect
- Execution processes continuing after WebSocket closed
- Memory growth tied to WebSocket connections

**Phase to address:**
Phase 3 + 5 (Integration) - Server-side cleanup, verify with network interruption tests

---

### Pitfall 9: Shell Injection in Script Execution

**What goes wrong:**
User-controlled script content or arguments are executed without sanitization, allowing shell injection attacks through script variables.

**Why it happens:**
- Passing user script content directly to `bash -c "..."`
- Not escaping special characters in script variables
- Allowing shell metacharacters in script parameters

**How to avoid:**
- Never execute user scripts through shell interpretation unless sandboxed
- Use script interpreters directly: `python script.py`, `bash script.sh`
- Validate script content for dangerous patterns before storage
- Implement script sandboxing (containers, gVisor, or seccomp)

```go
// Safe script execution
func executeScript(interpreter string, scriptPath string, args []string) error {
    allowedInterpreters := map[string]bool{
        "bash": true, "sh": true, "python3": true, "python": true,
    }
    if !allowedInterpreters[interpreter] {
        return errors.New("disallowed interpreter")
    }
    cmd := exec.Command(interpreter, append([]string{scriptPath}, args...)...)
    return cmd.Run()
}
```

**Warning signs:**
- Scripts containing `$()`, backticks, or `|` in stored content
- Execution failing with "unexpected token" errors

**Phase to address:**
Phase 3 (Backend) - Script execution engine

---

### Pitfall 10: Credential Exposure in Audit Logs

**What goes wrong:**
SSH command execution is logged for audit, but command output containing sensitive data (passwords, API keys, private keys) is also logged and stored unencrypted.

**Why it happens:**
- Logging full command output without sanitization
- Not redacting sensitive patterns from logs
- Debug logging capturing SSH auth handshake details

**How to avoid:**
- Implement output sanitization before logging
- Truncate execution logs to reasonable size (e.g., 64KB)
- Never log the actual SSH credential used
- Separate "audit log" (metadata only) vs "execution log" (sanitized output)

```go
func sanitizeForLog(output string) string {
    patterns := []*regexp.Regexp{
        regexp.MustCompile(`(?i)(password|passwd|pwd)[\s:=]+\S+`),
        regexp.MustCompile(`-----BEGIN [A-Z]+ PRIVATE KEY-----`),
    }
    result := output
    for _, p := range patterns {
        result = p.ReplaceAllString(result, "$1 [REDACTED]")
    }
    return result
}
```

**Warning signs:**
- Full command output stored in audit_logs table
- No redaction pattern defined
- Database backup contains sensitive execution data

**Phase to address:**
Phase 5 (Integration) - Audit log sanitization and credential redaction

---

## Critical Pitfalls: K8s Multi-Cluster Management (v1.2)

### Pitfall 11: Kubeconfig Credential Storage Without Proper Encryption

**What goes wrong:**
Kubeconfig files containing client certificates or bearer tokens are stored in the database in plain text or with weak encryption. If the database is compromised, attackers gain direct cluster access with the stored privileges.

**Why it happens:**
- Treating kubeconfig as "just a config file" rather than sensitive credential material
- Default GORM serialization stores the entire kubeconfig struct as JSON without encryption
- Using base64 encoding instead of proper encryption

**How to avoid:**
1. Store only the minimal necessary credential data (certificate-authority-data, token, etc.) separately
2. Encrypt sensitive fields using AES-256-GCM (same pattern as SSH credentials in v1.1)
3. Never log or expose kubeconfig contents in error messages
4. Implement credential rotation support from the start
5. Store encryption key in Kubernetes Secret, not ConfigMap or source code

**Warning signs:**
- Kubeconfig stored as TEXT/VARCHAR without encryption in models
- Error messages that include kubeconfig content
- No separate encryption key management for cluster credentials
- Same encryption key for all clusters

**Phase to address:**
Phase 1 (K8s Foundation) — Security cannot be retrofitted

---

### Pitfall 12: No Cluster Context Isolation Leading to Cross-Cluster Operations

**What goes wrong:**
A single client-go RESTConfig is reused across requests without proper context isolation. User A's request to list pods in namespace "default" accidentally targets User B's cluster because the global client was not reset.

**Why it happens:**
- client-go's `rest.Config` contains cluster, auth, and context information
- Without explicit per-request context creation, concurrent requests share state
- The `ClientConfigLoadingRules` merges multiple kubeconfig paths but doesn't automatically isolate per-request contexts

**How to avoid:**
1. Create a new client for each cluster connection using `clientcmd.RESTConfigFromKubeConfig()`
2. Store the RESTConfig per-cluster in a thread-safe map with proper locking
3. Never use package-level global variables for cluster clients
4. Implement cluster context validation on each request

```go
// CORRECT: Per-request cluster client creation
func getClusterClient(clusterID string) (*kubernetes.Clientset, error) {
    kubeconfig := getStoredKubeconfig(clusterID) // from DB, decrypted
    config, err := clientcmd.RESTConfigFromKubeConfig(kubeconfig)
    if err != nil {
        return nil, err
    }
    return kubernetes.NewForConfig(config)
}
```

**Warning signs:**
- Global `var clientset *kubernetes.Clientset`
- Client initialization in `init()` functions
- No clusterID parameter in cluster client getters
- Concurrent requests affecting each other

**Phase to address:**
Phase 1 (K8s Foundation) — Core client management pattern

---

### Pitfall 13: Inadequate Rate Limiting and Token Bucket Exhaustion

**What goes wrong:**
Platform makes uncontrolled API calls to K8s API servers. Each list/watch request consumes API server rate limit tokens. When multiple users query simultaneously, the API server rejects requests, causing platform-wide failures.

**Why it happens:**
- K8s API server uses a token bucket rate limiter (default: 400 QPS burst 200)
- Without client-side rate limiting, a single platform can saturate the API server's rate limiter
- Not using `client-go` built-in rate limiting configuration

**How to avoid:**
1. Implement client-side rate limiting using golang.org/x/time/rate or equivalent
2. Set `client-go` rate limiter via `rest.Config.QPS` and `rest.Config.Burst`
3. Use informer caches for watch-heavy operations instead of direct API calls
4. Implement request coalescing for concurrent identical list requests

```go
config.QPS = 50  // Below default 400, safe for shared clusters
config.Burst = 100
```

**Warning signs:**
- "Too many requests" errors from K8s API
- Random timeouts when querying clusters
- Prometheus metrics showing request spikes
- API server 429 errors in logs

**Phase to address:**
Phase 1 or 2 — Foundation before scaling

---

### Pitfall 14: Skipping API Group Version Validation

**What goes wrong:**
Platform assumes all K8s clusters have the same API versions (e.g., `apps/v1` for Deployments). When interacting with older clusters (1.16, 1.18), the API calls fail because `apps/v1` wasn't available until 1.16.

**Why it happens:**
- Developers test against modern K8s versions (1.27+) but production environments include older versions
- client-go returns errors without automatic fallback
- No API discovery logic implemented

**How to avoid:**
1. Use dynamic client for discovery-first API calls
2. Check API availability before calling specific API groups
3. Test against multiple K8s versions (1.22, 1.25, 1.28 minimum)
4. Implement graceful degradation when APIs are unavailable

```go
// DISCOVERY: Check API availability before calling
groups, err := discoveryClient.ServerGroups()
if err != nil {
    return err
}
// Check if "apps" group exists with "v1" version
```

**Warning signs:**
- Only testing against latest K8s version
- Hardcoded API versions in code
- No API discovery logic
- Failures on older cluster versions

**Phase to address:**
Phase 1 (K8s Foundation) — Compatibility layer in foundation

---

### Pitfall 15: Watch Connection Leaks from Informers

**What goes wrong:**
Informer watches are not properly stopped when cluster connections drop or are removed. File descriptors accumulate, eventually exhausting system limits and crashing the platform.

**Why it happens:**
- K8s informers maintain persistent watch connections
- When a cluster is deleted or network partition occurs, the informer stop channel must be explicitly closed
- If not, goroutines leak and connections remain open

**How to avoid:**
1. Track all informer stop channels per cluster
2. Implement graceful shutdown that closes all informers
3. Use `informerFactory.Stop <- struct{}{}` explicitly
4. Add periodic health check that validates informer connectivity

```go
type ClusterController struct {
    informers map[string]informerFactoryWrapper
    mu        sync.RWMutex
}

func (c *ClusterController) RemoveCluster(clusterID string) error {
    c.mu.Lock()
    defer c.mu.Unlock()
    if informer, ok := c.informers[clusterID]; ok {
        close(informer.stopCh)
        delete(c.informers, clusterID)
    }
    return nil
}
```

**Warning signs:**
- Goroutine count increasing over time
- File descriptor count (`lsof | grep -c kube`) growing
- Memory growth without corresponding workload
- Informer watch connections not closing

**Phase to address:**
Phase 2 (K8s Service Layer) — Resource management layer

---

### Pitfall 16: YAML Apply Without Validation Leading to Production Disruption

**What goes wrong:**
Direct YAML apply without dry-run validation causes immediate cluster changes. Typos or incorrect resource specifications instantly affect production workloads.

**Why it happens:**
- Skipping server-side dry-run validation
- No diff shown before apply
- No namespace/resource type confirmation

**How to avoid:**
1. Always do server-side dry-run (`--dry-run=server`) before actual apply
2. Show diff between current and new YAML before apply
3. Implement explicit confirmation for destructive operations (delete, scale to 0)
4. Track all apply operations in audit log

**Warning signs:**
- No dry-run in apply workflow
- Immediate changes visible in cluster without preview
- No confirmation dialog for production clusters

**Phase to address:**
Phase 1 (K8s Foundation) — Safety mechanisms

---

## Moderate Pitfalls

### Pitfall 17: 资产数据陈旧
**Prevention:** 优先从K8s API自动同步，提供"数据新鲜度"指标
**Phase:** Phase 3

### Pitfall 18: 企微审批对接隐含复杂度
**Prevention:** 预留2-3周专门时间，设计审批状态机，处理回调幂等性
**Phase:** Phase 2

### Pitfall 19: 前端状态管理混乱
**Prevention:** React Query统一数据获取，WebSocket和REST数据统一管理
**Phase:** Phase 1

### Pitfall 20: API响应格式不一致
**Prevention:** 第一个API就强制 `{code, message, data}` 格式
**Phase:** Phase 1

### Pitfall 21: 没有审计日志
**Prevention:** Phase 1 创建审计日志表，中间件自动记录所有写操作
**Phase:** Phase 1

### Pitfall 22: 配置管理与环境差异
**Prevention:** 外部服务地址通过配置文件/环境变量管理
**Phase:** Phase 1

---

### Pitfall 33: No Notification When User Approved/Rejected

**What goes wrong:**
User submits registration and has no way to know if they were approved or rejected. They may wait indefinitely not knowing the status.

**Why it happens:**
- Approval action only updates database, no external notification
- Frontend has no status page to check registration state
- Email/notification integration seen as "nice to have"

**How to avoid:**
- On approval/rejection, trigger email notification immediately
- Show clear status on frontend login page: "pending approval" vs "rejected"
- Provide in-app notification via SSE or polling
- For rejection, include reason if provided by admin

**Warning signs:**
- No email sending code in approval handler
- Frontend always shows "login" even after registration
- No status indicator on frontend

**Phase to address:**
Phase 3 (Frontend Integration) — User experience depends on notifications.

---

### Pitfall 34: Admin Rejection Without Reason

**What goes wrong:**
Admin rejects user registration with no explanation. User is frustrated, doesn't know what to fix or whether to try again.

**Why it happens:**
- Rejection form only has "reject" button, no reason field
- Reason not stored, can't be shown to user
- No feedback mechanism implemented

**How to avoid:**
- Make reason field required for rejection
- Store reason in database with rejection record
- Show reason to user in notification
- Consider "request more info" action before rejection

**Warning signs:**
- Rejection handler has no reason parameter
- No reason stored in user status history
- User cannot see why registration was rejected

**Phase to address:**
Phase 2 (User Management API) — UX consideration that affects adoption.

---

### Pitfall 35: Pending Users Not Visible in Admin Dashboard

**What goes wrong:**
Admin has no easy way to see how many users are pending approval. They must check a list with no filter or count indicator.

**Why it happens:**
- User list endpoint returns all users, no status filter
- No badge or count on navigation
- No dedicated "pending approvals" view

**How to avoid:**
- Add `?status=pending` filter on user list endpoint
- Show pending count badge in admin navigation
- Create dedicated pending approvals dashboard widget
- Sort pending users by registration date (oldest first)

**Warning signs:**
- Admin navigation has no pending count indicator
- No status filter on user list API
- Pending users mixed with active users

**Phase to address:**
Phase 3 (Frontend Integration) — Without visibility, admins won't process approvals.

---

## Technical Debt Patterns (SSH/Script)

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Skip encryption, store SSH creds base64 | Fast to implement | Full credential exposure on DB leak | Never |
| No timeout on SSH client | Simpler code | Goroutine leak, server hang | Never |
| WebSocket without ping/pong | Works in happy path | Orphaned connections, memory leak | Never |
| Execute scripts through `bash -c` | Full shell features | Shell injection attack surface | Only with sandboxing |
| Single SSH connection per execution | Simple | Connection overhead | Only for MVP |

---

## Technical Debt Patterns (K8s Multi-Cluster)

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Store kubeconfig as base64 | Fast implementation | Full cluster compromise if DB leaked | Never |
| Single global client per cluster | Simple code | Cross-request contamination | Never |
| Skip API discovery, use latest API | Works on dev cluster | Fails on prod older clusters | Never |
| No rate limiting on K8s API calls | Fast responses | Rate limit saturation | MVP only, must fix before production |
| Reuse HTTP transport between clusters | Memory savings | Connection pooling issues, credential bleed | Never |
| One service account token per cluster | Simple auth | No per-namespace granularity | MVP only |

---

## Technical Debt Patterns (User Management v1.3)

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| 24h JWT without refresh token | Simple, one token | Cannot revoke, 24h attack window | Never |
| No audit log on role changes | Faster development | Compliance issue, debugging hard | MVP only, must add before production |
| localStorage for JWT | Persists across reloads | XSS steals token | Never in production |
| Single approver per user | Simpler flow | No redundancy, bottleneck | MVP only |
| Sequential user IDs | Simpler URLs | Information disclosure | Never |

---

## Integration Gotchas (SSH/Script)

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| SSH | Reusing connections without checking if alive | Test connection health before reuse |
| SSH | Not handling host key changes | Store known_hosts, warn on changes |
| SSH | Parallel executions exhausting connection pool | Semaphore pattern for max parallelism |
| WebSocket | Client reconnect creates duplicate subscriptions | Deduplicate by execution ID |
| WebSocket | Sending large logs overwhelming client | Buffer and chunk, virtual scroll client-side |
| Database | Storing large script output in TEXT column | Use MEDIUMTEXT/LONGTEXT |

---

## Integration Gotchas (K8s Multi-Cluster)

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| **Kubeconfig Upload** | Accepting full kubeconfig without validation | Parse and re-encode to prevent malicious embedded scripts |
| **RBAC** | Mirroring platform RBAC to K8s RBAC 1:1 | K8s RBAC is additive; start with minimal view-only permissions |
| **Namespace Listing** | Not handling cluster-scoped vs namespace-scoped resources differently | Use `metav1.APIResource` to determine scope |
| **YAML Apply** | Using `kubectl apply` equivalent without dry-run | Implement server-side dry-run validation before apply |
| **Helm Integration** | Not tracking Helm release ownership across clusters | Store release history per cluster in DB |
| **Cluster Health** | Single health check ping = healthy | Check multiple components: API server, etcd, node count |
| **Token Expiry** | Not monitoring certificate/token expiration | Implement 30-day warning before expiration |

---

## Integration Gotchas (User Management v1.3)

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| JWT + User Status | Only checking token validity, ignoring user status field | Middleware: `if token.Valid && user.Status == "active"` |
| JWT + Casbin | Casbin loads policies at startup only | After role change: `casbinEnforcer.InvalidateCache()` then `LoadPolicy()` |
| JWT + Refresh | Long-lived JWT stored in localStorage | Use httpOnly cookie for refresh token, short-lived access token |
| User Registration + Email | Approval link predictable or never expires | Use cryptographically random token with 24h expiry |
| Admin Dashboard + User List | Missing pagination, no role filter | Add `?page=&limit=&status=&role=` parameters |
| JWT + Role Change | Existing JWT not updated | Design for eventual consistency, or query user status live |

---

## Performance Traps (SSH/Script)

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| SSH connection pool without limit | "dial tcp: no available ports" | Max pool size + wait queue | At 50+ concurrent executions |
| WebSocket log streaming without buffering | 1000 logs/sec overwhelms client | Batch send every 100ms | Fast-executing scripts |
| No execution timeout | Hung scripts consuming resources | Max execution time per script type | Scripts >5 min |
| Synchronous log write to DB | DB write blocks execution | Async write to buffer | High-frequency log output |

---

## Performance Traps (K8s Multi-Cluster)

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| **Informer without resource limits** | Memory grows with cluster size | Set `DefaultSharedInformerFactory`'s resync period, limit concurrent watches | 5+ clusters with 100+ namespaces each |
| **No pagination on list calls** | API timeout on large namespaces | Always use `ListOptions.Limit` and continue tokens | Namespaces with 1000+ pods |
| **Synchronous YAML validation** | API calls block HTTP handlers | Move validation to background queue | 10+ concurrent deploys |
| **No caching for read operations** | Redundant API server calls | Use informer caches for reads, direct API for writes | 20+ concurrent users per cluster |

---

## Performance Traps (User Management v1.3)

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| User list without pagination | Memory exhaustion, timeout | Always paginate: `LIMIT 20 OFFSET 0` | Above 1000 users |
| No index on user status column | Slow approval list query | Index: `CREATE INDEX idx_users_status ON users(status)` | Above 10000 users |
| Approval email on every status change | Email spam if race condition | Idempotent: only send if status actually changed | Always |
| Audit log write blocking approval | Slow approval response | Async write to audit log | High approval volume |

---

## Security Mistakes (SSH/Script)

| Mistake | Risk | Prevention |
|---------|------|------------|
| Storing SSH private key without encryption | Full server compromise if DB leaked | AES-256-GCM + K8s Secret for key |
| Allowing any user to execute scripts | Unauthorized code execution | RBAC: only admin role can execute |
| No audit trail for executions | No accountability | Log who/what/when/where |
| Script stored without validation | Malicious script execution | Content validation, dangerous pattern detection |
| SSH known_hosts not validated | MITM attack possible | Strict host key validation |
| No rate limiting on execution | DoS via resource exhaustion | Per-user execution rate limit |

---

## Security Mistakes (K8s Multi-Cluster)

| Mistake | Risk | Prevention |
|---------|------|------------|
| **Storing tokens in plain text** | Cluster compromise if DB leaked | AES-256-GCM encryption like SSH credentials |
| **No namespace isolation** | User A sees User B's workloads in same cluster | Implement K8s RBAC binding per platform user |
| **Kubeconfig with exec credentials** | Exec plugins may not work in platform context | Convert exec credentials to long-lived tokens during import |
| **No audit logging for K8s operations** | No visibility into who did what | Log all K8s API calls with user attribution |
| **Assuming cluster admin = platform admin** | Elevated privileges propagate incorrectly | Map platform roles to specific K8s RBAC roles, never cluster-admin |
| **Insecure TLS configuration for in-cluster traffic** | MITM within cluster | Always verify TLS, never skip server verification |

---

## Security Mistakes (User Management v1.3)

| Mistake | Risk | Prevention |
|---------|------|------------|
| JWT stored in localStorage | XSS steals token, 24h access | Use httpOnly cookie |
| No rate limiting on registration | Spam registration, account enumeration | 5 per IP per hour limit |
| Approval token predictable | Unauthorized approval | Cryptographically random tokens, 24h expiry |
| User status not checked in Casbin | Pending user has access | Check `user.Status == "active"` in middleware |
| Missing authorization on user endpoints | Non-admin accesses admin features | `IsAdmin()` middleware on all user mutation endpoints |
| User list for all authenticated | Information disclosure | Only admins can list users |
| No CSRF protection on admin actions | Cross-site admin role changes | Validate origin header or use SameSite cookies |

---

## "Looks Done But Isn't" Checklist

- [ ] **SSH Credentials:** Store method verified as encryption (not hashing), master key in K8s Secret
- [ ] **SSH Connection Pool:** Max connections configured, timeout set, pool exhaustion handled
- [ ] **WebSocket Cleanup:** Connection count metrics added, tested with network interruption
- [ ] **Script Injection:** Content validated before storage, shell interpretation removed
- [ ] **Execution Cancellation:** Signal sent to process, cleanup verified
- [ ] **Credential Redaction:** Audit logs reviewed for credential exposure
- [ ] **Execution Timeout:** All script types have max duration, orphan process cleanup verified
- [ ] **RBAC Enforcement:** Non-admin cannot call execution endpoints

**K8s Multi-Cluster Checklist:**
- [ ] **Cluster Import:** Often missing certificate validation — verify with `openssl x509 -in ca.crt -text` after upload
- [ ] **YAML Apply:** Often missing dry-run validation — verify apply succeeds in dry-run before actual apply
- [ ] **RBAC Mapping:** Often incomplete — verify every platform role maps to actual K8s ClusterRole/Role
- [ ] **Helm Support:** Often missing release state tracking — verify release status matches `helm list -A`
- [ ] **Multi-cluster Watch:** Often not properly stopped — verify goroutine cleanup with `runtime.NumGoroutine()` leak check
- [ ] **Kubeconfig Encryption:** Verify encrypted fields stored, not base64 plain text

**User Management v1.3 Checklist:**
- [ ] **Registration:** User created but no JWT issued yet — verify token is NOT returned on registration
- [ ] **Approval flow:** Approved user can actually login — verify before marking done
- [ ] **Role change:** Change takes effect without restart — test by checking Casbin enforcer state
- [ ] **Refresh token:** Logout revokes token — verify Redis key is deleted
- [ ] **Admin endpoints:** Non-admin gets 403, not 404 — verify actual status code
- [ ] **User list:** Password hashes never returned — verify response fields
- [ ] **Audit log:** Every role change logged — verify log entry format
- [ ] **JWT Storage:** Verify httpOnly cookie used, not localStorage
- [ ] **User status:** Pending user cannot access protected endpoints — verify 403 returned

---

## Phase-Specific Warnings

| Phase | Topic | Mitigation |
|-------|-------|------------|
| Phase 1 | 集成框架过度设计 | 简单优先，每个工具独立对接 |
| Phase 1 | RBAC设计过晚 | 第一个API就挂鉴权中间件 |
| Phase 1 | 没有审计日志 | 中间件自动记录写操作 |
| Phase 2 | WebSocket连接风暴 | SSE+聚合推送+Redis缓存 |
| Phase 2 | Jenkins状态同步 | 轮询+Webhook双模式 |
| Phase 2 | 企微审批复杂度 | 预留专门时间，设计状态机 |
| Phase 2 | 操作缺乏安全护栏 | 确认+审批+审计三重保护 |
| Phase 3 | SSH credential encryption | AES-256-GCM, key from K8s Secret |
| Phase 3 | SSH goroutine leak | Timeout + context + defer Close |
| Phase 3 | Shell injection | Interpreter allowlist, no bash -c |
| Phase 3 | Script execution timeout | Max duration per script type |
| Phase 5 | WebSocket cleanup | Ping/pong heartbeat, connection metrics |
| Phase 5 | Credential redaction | Log sanitization before storage |
| **K8s Phase 1** | Kubeconfig encryption | AES-256-GCM, key from K8s Secret |
| **K8s Phase 1** | Context isolation | Per-request client creation, no globals |
| **K8s Phase 1** | API version discovery | Dynamic client discovery before API calls |
| **K8s Phase 1** | Rate limiting | Set QPS/Burst on REST config |
| **K8s Phase 2** | Informer cleanup | Track and close stop channels per cluster |
| **K8s Phase 2** | YAML apply safety | Dry-run server before apply, show diff |
| **v1.3 Phase 1** | JWT session architecture | Refresh token pattern, not 24h JWT |
| **v1.3 Phase 1** | User status in auth | Check status field in all protected endpoints |
| **v1.3 Phase 1** | Casbin cache invalidation | Always invalidate on role change |
| **v1.3 Phase 2** | IDOR prevention | Validate target user ID vs current user |
| **v1.3 Phase 2** | Race condition | Transaction + status check before approval |
| **v1.3 Phase 3** | Notifications | Email + in-app on status change |

---

## Pitfall-to-Phase Mapping (SSH/Script)

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| SSH credential encryption | Phase 3 (Backend) | Verify encrypted in DB, key from K8s Secret |
| SSH goroutine leak | Phase 3 (Backend) | Load test with unresponsive host, monitor goroutines |
| WebSocket connection leak | Phase 3 + 5 | Network interruption test, connection count metrics |
| Shell injection | Phase 3 (Backend) | Unit test with injection payloads |
| Credential in logs | Phase 5 (Integration) | Security review of log output |
| Execution timeout | Phase 3 (Backend) | Test with infinite loop script |
| RBAC enforcement | Phase 3 (Backend) | Non-admin cannot call execution endpoints |
| Connection pool exhaustion | Phase 3 (Backend) | Load test with 50+ parallel executions |

---

## Pitfall-to-Phase Mapping (K8s Multi-Cluster)

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Kubeconfig encryption | Phase 1 (K8s Foundation) | Verify encrypted storage in DB, penetration test |
| Context isolation | Phase 1 (K8s Foundation) | Concurrent request testing with cluster switching |
| Rate limiting | Phase 1 or 2 | Load test with multiple concurrent users |
| API version validation | Phase 1 (K8s Foundation) | Test against minimum supported K8s version |
| Informer cleanup | Phase 2 (K8s Service Layer) | Long-running test with cluster add/remove cycles |
| RBAC mapping | Phase 1 (K8s Foundation) | Manual testing with different platform roles |
| YAML apply safety | Phase 1 (K8s Foundation) | Verify dry-run before apply workflow |
| Helm release tracking | Phase 2 or 3 | Verify helm list output matches platform state |
| Operation audit logging | Phase 2 | Query audit logs after K8s operations |

---

## Pitfall-to-Phase Mapping (User Management v1.3)

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Pending users bypass auth | Phase 1: Auth Middleware | Unit test: pending user cannot access protected endpoints |
| Casbin cache not invalidated | Phase 1: Auth Middleware | Integration test: role change takes effect within 1 second |
| Long-lived JWT without refresh | Phase 1: Auth Middleware | Security review: refresh token pattern implemented |
| JWT stored in localStorage | Phase 1: Frontend | Code review: no localStorage.getItem('token') |
| IDOR in user endpoints | Phase 2: User API | Penetration test: verify authorization on all user endpoints |
| Race condition approval | Phase 2: User API | Concurrency test: two simultaneous approvals handled |
| JWT claims not updated | Phase 1: Auth Middleware | Document behavior, provide force-relogin endpoint |
| Missing audit log | Phase 2: User API | Code review: all user mutations logged |
| No notification | Phase 3: Frontend | Manual test: approve user, verify notification |
| Rate limit on registration | Phase 1: Registration API | Load test: verify 5/minute limit enforced |

---

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Goroutine leak from hung SSH | MEDIUM | Deploy fix, restart pods, monitor goroutine count |
| Credential exposure in logs | HIGH | Rotate exposed credentials, audit log redaction |
| WebSocket memory leak | MEDIUM | Deploy fix with connection metrics, restart affected pods |
| Script injection exploit | CRITICAL | Disable execution API, security incident response |
| K8s kubeconfig leak | CRITICAL | Rotate all cluster credentials, audit access logs |
| Cross-cluster contamination | HIGH | Restart platform pods, implement request isolation |
| Informer connection leak | MEDIUM | Restart platform, implement proper cleanup |
| Rate limit saturation | LOW | Implement client-side throttling, wait for recovery |
| JWT compromised (localStorage) | HIGH | Force password reset, audit access logs, switch to httpOnly cookie |
| Improper role change | MEDIUM | Revert role change, force logout affected user |
| Unauthorized approval (token guess) | HIGH | Audit who was approved, disable affected accounts |

---

## Sources

- Go standard library `crypto/ssh` documentation and source
- OWASP Command Injection Prevention guidelines
- Kubernetes Secrets management best practices
- Industry post-mortems: SSH credential exposure incidents
- This project's existing patterns in `services/sse_service.go` and `middleware/audit.go`
- [client-go ClientConfigLoadingRules](https://github.com/kubernetes/client-go/blob/master/tools/clientcmd/loader.go) — Kubeconfig loading internals
- [client-go RESTConfigFromKubeConfig](https://github.com/kubernetes/client-go/blob/master/tools/clientcmd/client_config.go) — Per-request config creation pattern
- [K8s API Group Versioning](https://kubernetes.io/docs/concepts/overview/kubernetes-api/) — API version availability
- [K8s RBAC Documentation](https://kubernetes.io/docs/reference/access-authn-authz/rbac/) — RBAC patterns
- [K8s Informers](https://github.com/kubernetes/client-go/blob/master/tools/cache/shared_informer.go) — Proper informer lifecycle management
- [SIG Multicluster Charter](https://github.com/kubernetes/community/blob/master/sig-multicluster/README.md) — Multi-cluster best practices
- Casbin Go documentation: https://casbin.org/docs/get-started
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- JWT Best Practices (IETF draft): https://datatracker.ietf.org/doc/html/draft-ietf-oauth-jwt-bcp
- Gin middleware patterns: https://github.com/gin-gonic/gin

---

*Generated: 2026-04-21 (general platform pitfalls)*
*Updated: 2026-04-22 (SSH/script execution pitfalls)*
*Updated: 2026-04-27 (K8s multi-cluster management pitfalls)*
*Updated: 2026-04-28 (User Management v1.3 pitfalls)*

---

## Critical Pitfalls: User Management UI Improvements (v1.4)

### Pitfall 36: Expanding PendingUsersPage Breaks Existing Approval Workflow

**What goes wrong:** The existing `PendingUsersPage` at `/operations/pending-users` is tightly coupled to pending-only data. When you rename/repurpose it to show all users, the approval action buttons (Approve/Reject) will appear for non-pending users, causing API errors when clicking them.

**Why it happens:** The current UI assumes all rows in the table are `status=pending`. The `usePendingUsers` hook queries `/pending-users` endpoint which only returns pending users. Columns include Approve/Reject action buttons that call `/pending-users/:id/approve` and `/pending-users/:id/reject` APIs.

**Consequences:**
- Clicking "Approve" on an already-approved user returns 500 error ("user not found or not pending")
- Reject button appears for approved/rejected users where it should not
- The meaning of the page becomes confusing to admins

**Prevention:**
1. Create a new `UsersPage.tsx` component for the full user list (recommended)
2. Keep `PendingUsersPage.tsx` as-is for pending-only view
3. Or add conditional rendering: only show Approve/Reject buttons when `status === 'pending'`
4. Add status filter tabs to differentiate views

**Warning signs:**
```tsx
// Dangerous pattern:
const columns = [
  // ... all columns including action buttons
  // No status check before rendering action buttons
]
```

**Phase to address:** User list page creation phase.

---

### Pitfall 37: Role Assignment Modal Shows Wrong User's Data

**What goes wrong:** When rapidly clicking "Authorize Role" buttons on different rows, the modal sometimes shows or modifies the wrong user due to stale closure over row data.

**Why it happens:** React state updates are asynchronous. If you store `selectedUserId` in a single state variable and a user clicks a button on row 5 while the modal for row 3 is still opening, race conditions occur.

**Consequences:**
- Admin assigns wrong role to wrong user
- Audit log shows incorrect actions
- Difficult to debug due to timing sensitivity

**Prevention:**
1. Use a modal pattern where the selected user data is passed directly to the modal component
2. Pass `user={rowData}` prop instead of just `userId`
3. Use functional state updates

**Warning signs:**
```tsx
// Dangerous pattern:
const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
const openModal = (id: number) => setSelectedUserId(id); // Just ID, not full object

// Safe pattern:
const [selectedUser, setSelectedUser] = useState<User | null>(null);
const openModal = (user: User) => setSelectedUser(user); // Full object
```

**Phase to address:** Role assignment modal implementation.

---

### Pitfall 38: Approval History Endpoint Missing

**What goes wrong:** The `UserApprovalRecord` model exists and records are created during approve/reject, but no API endpoint retrieves this history.

**Why it happens:** The v1.3 implementation created the approval record model and service methods but only exposed endpoints for creating records (via approve/reject actions), not for reading history.

**Consequences:**
- Frontend cannot display approval history even if UI is built
- The "show approval time, approver info" requirement cannot be met
- Need backend work after frontend is done

**Prevention:**
1. **Phase 12 (Backend) must include:** `GET /users/:id/approval-history` endpoint
2. Backend returns: `{ list: UserApprovalRecord[], total: number }`
3. Frontend should not be started until this endpoint exists

**Warning signs:**
```go
// Warning sign: Model exists but no query method
type UserApprovalRecord struct { ... }

// No corresponding method in user_service.go:
// - GetApprovalHistory(userID uint) ([]UserApprovalRecord, error)
```

**Phase to address:** Backend phase before frontend work begins.

---

### Pitfall 39: Casbin Cache Not Invalidated After Role Assignment

**What goes wrong:** After assigning a role via the new UI, the user still has old permissions until their JWT expires or they re-login.

**Why it happens:** The `AssignRoleWithCacheInvalidation` method exists in `UserService` and is called by `AssignRole` controller. However, if the frontend doesn't handle the response correctly or if there are multiple backend instances without shared cache invalidation signals, old permissions persist.

**Consequences:**
- User with new role cannot access new resources
- User with old role still has access to resources they should not
- Admin frustration and potential security issue

**Prevention:**
1. Verify `POST /users/assign-role` response handling in frontend
2. Ensure `AssignRoleWithCacheInvalidation` (not plain `AssignRole`) is called
3. Consider invalidating the specific user's Casbin policy, not entire cache
4. For multi-instance deployments: use Redis pub/sub for cache invalidation across instances

**Current code check:**
```go
// user_controller.go line 74 - this is correct
if err := ctrl.svc.AssignRoleWithCacheInvalidation(req.UserID, req.RoleID); err != nil {
```

**Phase to address:** Integration phase - verify correct backend method is called.

---

### Pitfall 40: Missing Role List API for Frontend

**What goes wrong:** The role assignment modal needs to show available roles, but no frontend hook or API endpoint exists for listing roles.

**Why it happens:** Roles are referenced in User model but there's no `RoleService.List()` or frontend hook `useRoles()`.

**Consequences:**
- Role dropdown in modal has no options
- Must hardcode roles in frontend (bad) or add backend endpoint (scope creep)

**Prevention:**
1. Backend: Add `GET /roles` endpoint returning `[{ id, name, description }]`
2. Frontend: Create `useRoles()` hook before building role assignment modal
3. Or: if roles are static, add them to a constants file

**Phase to address:** Backend phase before frontend modal work.

---

### Pitfall 41: Pagination State Collisions

**What goes wrong:** When switching between "All Users" and "Pending Users" tabs, pagination state from the previous view persists, causing empty pages or incorrect counts.

**Why it happens:** TanStack Query caches by `queryKey`. If both views use similar keys like `['users', page, pageSize]` without differentiating the filter, cached data from one view appears in another.

**Prevention:**
```tsx
// useUsers for all users
queryKey: ['users', 'all', page, pageSize]

// usePendingUsers keeps existing key
queryKey: ['pending-users', page, pageSize]
```

**Phase to address:** User list page implementation.

---

### Pitfall 42: Approval History Modal/page Not Accessible from User List

**What goes wrong:** The requirement "show approval time, approver info" suggests clicking on a user shows their history, but no such interaction is defined.

**Why it happens:** Scope is ambiguous - is it a tooltip on hover? A separate page? A modal?

**Prevention:**
1. Add a "History" button/action in the user list row
2. Opens a modal showing `UserApprovalRecord` for that user
3. Or: Click on user email/username navigates to user detail page with history tab

**Phase to address:** UI design phase - define interaction pattern.

---

### Pitfall 43: No Loading State for Role Assignment

**What goes wrong:** After clicking "Authorize Role", the button shows no loading indicator while the API call is in flight, leading to double-clicks.

**Why it happens:** The mutation's `isPending` state is not connected to the button's `loading` prop.

**Prevention:**
```tsx
<Button
  type="primary"
  loading={assignRoleMutation.isPending}
  onClick={() => assignRoleMutation.mutate(selectedRoleId)}
>
  Confirm
</Button>
```

**Phase to address:** Role assignment modal implementation.

---

### Pitfall 44: Missing Authorization Check for Role Assignment Endpoint

**What goes wrong:** Non-admin users can access the user list and attempt to assign roles if they guess the API endpoint, because the frontend hides the button but the backend doesn't enforce admin-only access.

**Why it happens:** The `/users/assign-role` endpoint uses the generic `CasbinMiddleware` which may not have explicit policy for this endpoint, or the policy allows non-admins.

**Prevention:**
1. Verify Casbin policy exists:
```go
e.AddPolicy("admin", "/api/v1/users/assign-role", "POST")
```
2. Verify middleware applies to this route (currently in routes/user.go line 15: `users.Use(middleware.CasbinMiddleware(casbinSvc))`)
3. Add explicit admin-only check as done in pending-users routes (lines 27-35)

**Phase to address:** Backend security verification phase.

---

### Pitfall 45: Large Approval History Query Performance

**What goes wrong:** Approval history for a user with many approval attempts (or all users) returns too many records, causing slow page loads or timeouts.

**Why it happens:** `UserApprovalRecord` is not paginated in current design. For a busy system with many registrations, this could be hundreds of records.

**Prevention:**
1. Add pagination to approval history: `GET /users/:id/approval-history?page=1&pageSize=20`
2. Add `UserID` index on `user_approval_records` table (already has `gorm:"index"`)
3. Consider showing only last N records by default with "show more" option

**Phase to address:** Backend implementation of approval history endpoint.

---

## Moderate Pitfalls: User Management UI Improvements (v1.4)

### Pitfall 46: Status Badge Colors Inconsistent Across UI

**What goes wrong:** The requirement says "approved=green, rejected=red, pending=yellow" but existing UI elsewhere may use different conventions, causing visual inconsistency.

**Why it happens:** No design system document specifying color semantics. Different components may use ad-hoc colors.

**Prevention:**
1. Define `STATUS_COLORS` constant:
```tsx
const STATUS_COLORS = {
  approved: 'green',
  rejected: 'red',
  pending: 'gold', // Ant Design uses 'gold' not 'yellow'
} as const;
```
2. Apply consistently to `Tag` or `Badge` components

**Phase to address:** UI implementation phase.

---

### Pitfall 47: Menu Navigation Doesn't Include Full User List

**What goes wrong:** The navigation menu at `MainLayout.tsx` has "用户审批" under Operations, but no entry point for the new full user list page.

**Why it happens:** The current menu is hardcoded with specific routes. Adding a new page requires adding a menu item.

**Prevention:**
1. Add new menu item under Operations or as separate top-level item
2. Or add tab/filter within existing PendingUsersPage

**Current menu structure (MainLayout.tsx lines 42-48):**
```tsx
const operationsMenu = {
  key: 'operations',
  children: [
    // ...
    { key: '/operations/pending-users', label: '用户审批' },
    // No full user list
  ],
};
```

**Phase to address:** Navigation/menu update phase.

---

## Phase-Specific Warnings (v1.4)

| Phase Topic | Likely Pitfall | Mitigation |
|-------------|---------------|------------|
| Backend: Approval history endpoint | Missing endpoint (Pitfall 38) | Add `GET /users/:id/approval-history` before frontend starts |
| Backend: Role list endpoint | Missing endpoint (Pitfall 40) | Add `GET /roles` endpoint or define static constants |
| Frontend: New user list page | Breaks existing workflow (Pitfall 36) | Create separate component, don't modify PendingUsersPage |
| Frontend: Role assignment modal | Race condition (Pitfall 37) | Pass full user object to modal |
| Integration: Role assignment | Cache not invalidated (Pitfall 39) | Verify `AssignRoleWithCacheInvalidation` is called |
| Integration: Permissions | Non-admin access (Pitfall 44) | Verify Casbin policy for `assign-role` endpoint |
| UI: Navigation | No entry point (Pitfall 47) | Add menu item for full user list |

---

## Pitfall-to-Phase Mapping (User Management v1.4)

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| Expanding pending page breaks workflow | Create new UsersPage component | Non-pending users show no action buttons |
| Role modal race condition | Pass full user object | Rapid clicking doesn't assign wrong role |
| Missing approval history API | Backend first | API returns history before UI starts |
| Casbin cache not invalidated | Backend verification | Role change takes effect immediately |
| Missing role list API | Backend or constants | Modal dropdown has all roles |
| Pagination state collision | Query key differentiation | Switching views doesn't corrupt pagination |
| Missing authorization | Casbin policy check | Non-admin gets 403 on assign-role |
| Approval history performance | Pagination | Large history loads quickly with pagination |

---

## "Looks Done But Isn't" Checklist (v1.4)

- [ ] **User list page:** Created as separate component, not repurposed PendingUsersPage
- [ ] **Status badges:** Green/red/gold colors applied consistently
- [ ] **Role assignment modal:** Full user object passed, not just ID
- [ ] **Approval history endpoint:** `GET /users/:id/approval-history` returns paginated data
- [ ] **Role list endpoint:** `GET /roles` exists or roles defined as constants
- [ ] **Casbin policy:** `assign-role` endpoint restricted to admin role
- [ ] **Cache invalidation:** Role change uses `AssignRoleWithCacheInvalidation`
- [ ] **Loading states:** Buttons show loading during API calls
- [ ] **Navigation:** Full user list accessible from menu

---

## Recovery Strategies (v1.4)

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|---------------|
| Wrong user role assigned | MEDIUM | Re-assign correct role, audit log review |
| Approval history not displaying | LOW | Add missing backend endpoint |
| Non-admin accessed role assignment | HIGH | Audit who attempted, verify 403 returned |
| Cache not invalidated | MEDIUM | Manual cache invalidation, force logout affected users |

---

## Sources

- Codebase analysis: `models/user.go`, `models/user_approval.go`, `models/role.go`
- Codebase analysis: `services/user_service.go`, `controllers/user_controller.go`
- Codebase analysis: `frontend/src/pages/Operations/PendingUsersPage.tsx`
- Codebase analysis: `frontend/src/hooks/usePendingUsers.ts`
- Codebase analysis: `services/casbin_service.go`
- LOW confidence: External web search unavailable, findings based on existing codebase patterns and general React/Golang best practices
