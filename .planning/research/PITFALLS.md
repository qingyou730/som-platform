# Pitfalls Research: SOM-Platform

**Domain:** 公司级运维自动化统一入口平台
**Researched:** 2026-04-21 (general), 2026-04-22 (SSH/script execution)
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

## Moderate Pitfalls

### Pitfall 11: 资产数据陈旧
**Prevention:** 优先从K8s API自动同步，提供"数据新鲜度"指标
**Phase:** Phase 3

### Pitfall 12: 企微审批对接隐含复杂度
**Prevention:** 预留2-3周专门时间，设计审批状态机，处理回调幂等性
**Phase:** Phase 2

### Pitfall 13: 前端状态管理混乱
**Prevention:** React Query统一数据获取，WebSocket和REST数据统一管理
**Phase:** Phase 1

### Pitfall 14: API响应格式不一致
**Prevention:** 第一个API就强制 `{code, message, data}` 格式
**Phase:** Phase 1

### Pitfall 15: 没有审计日志
**Prevention:** Phase 1 创建审计日志表，中间件自动记录所有写操作
**Phase:** Phase 1

### Pitfall 16: 配置管理与环境差异
**Prevention:** 外部服务地址通过配置文件/环境变量管理
**Phase:** Phase 1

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

## Performance Traps (SSH/Script)

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| SSH connection pool without limit | "dial tcp: no available ports" | Max pool size + wait queue | At 50+ concurrent executions |
| WebSocket log streaming without buffering | 1000 logs/sec overwhelms client | Batch send every 100ms | Fast-executing scripts |
| No execution timeout | Hung scripts consuming resources | Max execution time per script type | Scripts >5 min |
| Synchronous log write to DB | DB write blocks execution | Async write to buffer | High-frequency log output |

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

## "Looks Done But Isn't" Checklist

- [ ] **SSH Credentials:** Store method verified as encryption (not hashing), master key in K8s Secret
- [ ] **SSH Connection Pool:** Max connections configured, timeout set, pool exhaustion handled
- [ ] **WebSocket Cleanup:** Connection count metrics added, tested with network interruption
- [ ] **Script Injection:** Content validated before storage, shell interpretation removed
- [ ] **Execution Cancellation:** Signal sent to process, cleanup verified
- [ ] **Credential Redaction:** Audit logs reviewed for credential exposure
- [ ] **Execution Timeout:** All script types have max duration, orphan process cleanup verified
- [ ] **RBAC Enforcement:** Non-admin cannot call execution endpoints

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

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Goroutine leak from hung SSH | MEDIUM | Deploy fix, restart pods, monitor goroutine count |
| Credential exposure in logs | HIGH | Rotate exposed credentials, audit log redaction |
| WebSocket memory leak | MEDIUM | Deploy fix with connection metrics, restart affected pods |
| Script injection exploit | CRITICAL | Disable execution API, security incident response |

---

## Sources

- Go standard library `crypto/ssh` documentation and source
- OWASP Command Injection Prevention guidelines
- Kubernetes Secrets management best practices
- Industry post-mortems: SSH credential exposure incidents
- This project's existing patterns in `services/sse_service.go` and `middleware/audit.go`

---

*Generated: 2026-04-21 (general platform pitfalls)*
*Updated: 2026-04-22 (SSH/script execution pitfalls)*
