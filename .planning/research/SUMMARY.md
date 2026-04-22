# Project Research Summary

**Project:** SOM-Platform (Smart Operations Management Platform)
**Domain:** 运维自动化执行引擎 (Automation Execution Engine)
**Researched:** 2026-04-22
**Confidence:** MEDIUM

## Executive Summary

SOM-Platform v1.1 adds automation execution capabilities, enabling SSH credential management, remote script execution, and real-time log streaming. The architecture follows existing MVC patterns while introducing async job execution, encrypted credential storage, and WebSocket-based log streaming.

**Key technical decisions:**
- SSH: `golang.org/x/crypto/ssh` (v0.50.0 already in go.mod) + connection pooling
- WebSocket: `github.com/coder/websocket` (nhooyr/websocket successor)
- Encryption: AES-256-GCM (Go standard library) for SSH credential storage
- Execution: Async with bounded goroutine worker pool + WebSocket log broadcasting

**Critical risks to mitigate:**
1. SSH credential exposure (must use AES-256-GCM, key in K8s Secret)
2. Goroutine leaks from hung SSH sessions (must have timeout + context cancellation)
3. WebSocket connection leaks (must handle disconnect + ping/pong heartbeat)
4. Shell injection in script execution (must use interpreter allowlist, not `bash -c`)

## Key Findings

### Recommended Stack

**Core technologies for SSH execution:**

| Technology | Purpose | Why Recommended |
|------------|---------|-----------------|
| golang.org/x/crypto/ssh | SSH client | Go官方维护，v0.50.0已存在于go.mod，无需新增 |
| github.com/coder/websocket | WebSocket服务端 | nhooyr/websocket继任者，活跃维护 |
| crypto/aes (Go标准库) | AES-256-GCM加密 | 凭证加密，零依赖 |
| crypto/rand (Go标准库) | 随机数生成 | IV/Nonce生成 |
| github.com/google/uuid | UUID生成 | 任务ID，已存在v1.6.0 |

**No new dependencies needed** for Go backend (WebSocket coder/websocket is the only addition). Frontend uses native WebSocket API with Zustand for state management.

### Expected Features

**Must have (table stakes):**
- SSH credential CRUD (password + private key)
- Credential encryption with AES-256-GCM
- Host-credential association + connection test
- Script CRUD with multi-interpreter support (bash/python)
- Serial execution with status tracking
- Execution history query

**Should have (competitive):**
- WebSocket real-time log streaming
- Parallel execution with worker pool
- Execution cancellation
- Credential grouping and audit
- Connection pool management

**Defer (v2+):**
- Script version control
- Script parameters/templating
- Execution approval workflow
- LDAP credential sync

### Architecture Approach

Four new data models: `SSHCredential`, `SSHHost`, `Script`, `Execution`. Follows existing MVC pattern with services in `services/`, models in `models/`, routes in `routes/`. Three new `pkg/` packages isolate complexity:
- `pkg/ssh/`: SSH client wrapper + executor with connection pool
- `pkg/crypto/`: AES-256-GCM encryption helpers
- `pkg/ws/`: ExecutionHub for WebSocket log broadcasting

**Execution flow:**
1. POST /api/v1/executions -> returns 202 + execId
2. Background goroutine picks up job from queue
3. SSHExecutor decrypts credential, dials host, runs script
4. Logs stream via Redis Pub/Sub -> ExecutionHub -> WebSocket -> browser
5. ExecutionRecord updated on completion

### Critical Pitfalls

1. **SSH credential encryption using reversible scheme with static key** — Must use AES-256-GCM, key from K8s Secret, implement envelope encryption (encrypt credential with data key, encrypt data key with master key)

2. **SSH goroutine leak from hung connections** — Always set `Timeout` on SSH client, use context with deadline, close client/session in defer immediately, implement connection pool with max limits

3. **WebSocket connection leak on disconnect** — Handle HTTP context cancellation, implement ping/pong heartbeat every 30s, track all active executions per connection for cleanup

4. **Shell injection in script execution** — Never use `bash -c` with user script content, use interpreter allowlist (bash/sh/python3), validate content before storage

5. **Credential exposure in audit logs** — Implement output sanitization before logging, truncate execution logs, separate audit log (metadata only) from execution log (sanitized output)

## Implications for Roadmap

Based on research, suggested phase structure:

### Phase 1: Data Models & Encryption Foundation
**Rationale:** All other components depend on credential encryption. Must establish secure storage pattern before any execution functionality.
**Delivers:** 4 new GORM models + AES-256-GCM encryption in pkg/crypto/
**Addresses:** Credential encryption, script storage, host model
**Avoids:** Pitfall #1 (credential encryption)

### Phase 2: Service Layer & SSH Client
**Rationale:** CRUD operations and SSH connectivity testing are prerequisites for execution engine.
**Delivers:** CredentialService, SSHHostService, ScriptService + pkg/ssh/client.go
**Avoids:** Pitfall #2 (goroutine leak via timeout configuration)

### Phase 3: Execution Engine & WebSocket
**Rationale:** Core value delivery - async execution with real-time logs. Must have solid foundation first.
**Delivers:** ExecutionService (worker pool), ExecutionHub (WebSocket), execution controller
**Avoids:** Pitfall #3 (WebSocket cleanup), Pitfall #4 (shell injection via interpreter allowlist)

### Phase 4: Frontend & Integration
**Rationale:** UI integration and end-to-end testing.
**Delivers:** React pages, TanStack Query hooks, WebSocket client, Zustand store
**Avoids:** Pitfall #5 (credential exposure via frontend logs)

### Phase Ordering Rationale

- **Models before services**: Encryption logic needed by credential service
- **Services before execution**: Can't execute without hosts and scripts
- **Execution before frontend**: Backend API must exist first
- **Each phase builds on previous**: No shortcuts possible

### Research Flags

Phases likely needing deeper research during planning:
- **Phase 3 (Execution Engine):** Complex async patterns, may need research-phase for WebSocket scaling (Redis Pub/Sub vs direct broadcast)
- **Phase 4 (Frontend):** TanStack Query + WebSocket integration patterns need verification

Phases with standard patterns (skip research-phase):
- **Phase 1:** GORM AutoMigrate patterns already established in project
- **Phase 2:** CRUD service patterns from existing services/auth_service.go

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | golang.org/x/crypto v0.50.0 verified in go.mod, coder/websocket clear successor |
| Features | MEDIUM | Based on industry standards (Ansible/Rundeck), not library-specific docs |
| Architecture | MEDIUM | Follows existing project patterns, verified via codebase conventions |
| Pitfalls | MEDIUM | Based on training data and Go standard library docs, needs implementation verification |

**Overall confidence:** MEDIUM

### Gaps to Address

- **Redis Pub/Sub vs direct broadcast for WebSocket scaling**: Need to decide during Phase 3 based on concurrent user requirements
- **K8s Secret vs config for encryption key**: Needs coordination with deployment team
- **具体的超时阈值和并发限制**: 需要根据实际负载测试确定 (建议 Phase 3 负载测试)

## Sources

### Primary (HIGH confidence)
- go.mod — golang.org/x/crypto v0.50.0 验证存在
- 项目现有 CLAUDE.md — coder/websocket 偏好已建立
- Go 标准库文档 — crypto/aes, crypto/cipher, crypto/ssh

### Secondary (MEDIUM confidence)
- SSH 执行模式基于行业标准 (Ansible, Rundeck 模式)
- WebSocket 实时日志基于常见 WebSocket 最佳实践
- OWASP Command Injection Prevention guidelines

### Tertiary (LOW confidence)
- 具体库版本和API需在实现时验证
- 性能参数 (超时阈值、并发限制) 需根据实际负载确定

---
*Research completed: 2026-04-22*
*Ready for roadmap: yes*
