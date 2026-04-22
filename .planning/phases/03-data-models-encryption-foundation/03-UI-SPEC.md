---
phase: 3
slug: data-models-encryption-foundation
status: draft
shadcn_initialized: false
preset: not applicable
created: 2026-04-22
---

# Phase 3 — UI Design Contract

> Backend API contract and data visibility rules for Phase 3 data models and encryption foundation. Frontend will consume these contracts in Phase 6.

---

## Phase Nature

**This is a backend-only phase.** No frontend UI components, pages, or styling are produced in Phase 3. The UI contract defines API response shapes, data visibility rules, and validation patterns that Phase 6 frontend will implement.

---

## Design System (Inherited by Phase 6)

| Property | Value | Source |
|----------|-------|--------|
| Tool | none | Backend-only phase |
| Component library | Ant Design v5 | CLAUDE.md |
| Styling | TailwindCSS v4 | CLAUDE.md |
| Font | System stack (-apple-system, BlinkMacSystemFont, Segoe UI, Roboto) | index.css |
| UI Style | Aliyun console style | CLAUDE.md |

---

## API Response Format

All API responses follow the established pattern:

```json
{
  "code": 0,
  "message": "success",
  "data": { ... }
}
```

### Response Convention

| HTTP Code | code field | Usage |
|-----------|------------|-------|
| 200 | 0 | Success |
| 400 | 400 | Validation error, malformed request |
| 401 | 401 | Unauthorized (no token / token expired) |
| 403 | 403 | Forbidden (insufficient permissions) |
| 404 | 404 | Resource not found |
| 500 | 500 | Internal server error |

### List Response Pagination

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "items": [...],
    "total": 100,
    "page": 1,
    "pageSize": 20
  }
}
```

---

## Data Visibility Rules

### CRED — SSH Credentials

| Field | Visibility | Rationale |
|-------|------------|-----------|
| id | always | Internal reference |
| name | always | Display name for selection |
| type | always | password / private_key for UI display |
| username | always | Needed for SSH connection |
| password_encrypted | NEVER exposed | Encrypted storage only |
| private_key_encrypted | NEVER exposed | Encrypted storage only |
| created_at | always | Audit trail |
| updated_at | always | Audit trail |
| hosts | always (id array) | Association only, not full object |

**Critical Rule:** Private key content (encrypted or plaintext) MUST NEVER appear in any API response to the client. The `private_key_encrypted` field exists in the database but is excluded from JSON serialization.

### HOST — SSH Hosts

| Field | Visibility | Notes |
|-------|------------|-------|
| id | always | Internal reference |
| name | always | Display name |
| hostname | always | IP or DNS hostname |
| port | always | SSH port, default 22 |
| tags | always | JSON array for filtering |
| default_credential_id | always (id only) | Links to credential, not full object |
| created_at | always | Audit trail |
| updated_at | always | Audit trail |

### SCRIPT — Scripts

| Field | Visibility | Notes |
|-------|------------|-------|
| id | always | Internal reference |
| name | always | Display name |
| description | always | Script purpose |
| interpreter | always | bash / sh / python3 |
| content | always (owner only) | Full content visible to creator |
| size_kb | always | For display, not editable |
| created_at | always | Audit trail |
| updated_at | always | Audit trail |

---

## Form Validation Contracts

### Credential Form (Password)

| Field | Rules |
|-------|-------|
| name | required, 1-64 chars, no special chars except -_ |
| username | required, 1-64 chars, SSH username format |
| password | required, 1-256 chars |

### Credential Form (Private Key)

| Field | Rules |
|-------|-------|
| name | required, 1-64 chars, no special chars except -_ |
| username | required, 1-64 chars, SSH username format |
| private_key | required, begins with -----BEGIN |

### Host Form

| Field | Rules |
|-------|-------|
| name | required, 1-64 chars |
| hostname | required, valid hostname or IP format |
| port | optional, 1-65535, default 22 |
| tags | optional, array of strings, max 10 tags |
| default_credential_id | optional, valid credential id |

### Script Form

| Field | Rules |
|-------|-------|
| name | required, 1-64 chars |
| description | optional, max 256 chars |
| interpreter | required, one of: bash, sh, python3 |
| content | required, max 64KB, non-empty |

---

## Error State Contracts

### Validation Error (400)

```json
{
  "code": 400,
  "message": "validation failed",
  "data": {
    "errors": [
      { "field": "hostname", "message": "invalid hostname format" },
      { "field": "port", "message": "must be between 1 and 65535" }
    ]
  }
}
```

### Not Found Error (404)

```json
{
  "code": 404,
  "message": "credential not found",
  "data": null
}
```

### Authorization Error (403)

```json
{
  "code": 403,
  "message": "insufficient permissions",
  "data": null
}
```

### Encryption Error (500)

```json
{
  "code": 500,
  "message": "encryption operation failed",
  "data": null
}
```

---

## Empty State Contracts (For Phase 6 UI)

| Resource | Empty Heading | Empty Body |
|----------|---------------|-------------|
| Credentials list | "暂无凭证" | "点击上方按钮添加 SSH 凭证，支持密码和私钥类型" |
| Hosts list | "暂无主机" | "点击上方按钮添加 SSH 主机，关联凭证后可测试连接" |
| Scripts list | "暂无脚本" | "点击上方按钮上传运维脚本，支持 bash/sh/python3" |

---

## Destructive Action Contracts

| Action | Confirmation Required | Confirmation Text |
|--------|----------------------|-------------------|
| Delete credential | Yes | "删除凭证 {name}？删除后关联主机的连接测试将失败" |
| Delete host | Yes | "删除主机 {name}？此操作不可恢复" |
| Delete script | Yes | "删除脚本 {name}？关联的执行记录将保留但无法重放" |

---

## API Endpoints Summary (Phase 3)

### Credentials

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/credentials | List credentials (paginated, no sensitive data) |
| GET | /api/v1/credentials/:id | Get credential detail (no sensitive data) |
| POST | /api/v1/credentials | Create credential (accepts plaintext, encrypts on write) |
| PUT | /api/v1/credentials/:id | Update credential |
| DELETE | /api/v1/credentials/:id | Delete credential |
| POST | /api/v1/credentials/:id/test | Test credential connection |

### Hosts

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/hosts | List hosts (paginated) |
| GET | /api/v1/hosts/:id | Get host detail |
| POST | /api/v1/hosts | Create host |
| PUT | /api/v1/hosts/:id | Update host |
| DELETE | /api/v1/hosts/:id | Delete host |
| POST | /api/v1/hosts/:id/test | Test single host connection (sync, 30s timeout) |
| POST | /api/v1/hosts/batch-test | Batch test hosts (async, configurable concurrency) |

### Scripts

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/v1/scripts | List scripts (paginated) |
| GET | /api/v1/scripts/:id | Get script detail (includes content) |
| POST | /api/v1/scripts | Create script |
| PUT | /api/v1/scripts/:id | Update script |
| DELETE | /api/v1/scripts/:id | Delete script |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| none | none | not required |

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS (empty states, error messages, destructive confirmations defined)
- [ ] Dimension 2 Visuals: PASS (backend-only phase, no frontend components)
- [ ] Dimension 3 Color: PASS (not applicable to backend phase)
- [ ] Dimension 4 Typography: PASS (not applicable to backend phase)
- [ ] Dimension 5 Spacing: PASS (not applicable to backend phase)
- [ ] Dimension 6 Registry Safety: PASS (no third-party components)

**Approval:** pending
