# Phase 3 Plan: Data Models & Encryption Foundation

**Phase:** 03
**Slug:** data-models-encryption-foundation
**Goal:** 建立加密存储的数据模型层，支持 SSH 凭证、主机和脚本的持久化
**Status:** Planning

---

## Requirements Coverage

| Requirement | Description | Wave | Plan File |
|-------------|-------------|------|-----------|
| CRED-01 | SSH 密码凭证，AES-256-GCM 加密存储 | 1, 2, 3, 4 | 03-WAVE[1-4] |
| CRED-02 | SSH 私钥凭证，AES-256-GCM 加密存储 | 1, 2, 3, 4 | 03-WAVE[1-4] |
| CRED-03 | 查看/编辑/删除凭证，私钥内容不可见 | 2, 3, 4 | 03-WAVE[2-4] |
| CRED-04 | 凭证可被多个主机共享（多对多） | 2, 3, 4 | 03-WAVE[2-4] |
| HOST-01 | 添加 SSH 主机（名称 + IP/主机名 + 端口 + 标签） | 2, 3, 4 | 03-WAVE[2-4] |
| HOST-02 | 主机关联默认凭证 | 2, 3, 4 | 03-WAVE[2-4] |
| HOST-03 | 测试主机连接 | 2, 3, 4 | 03-WAVE[2-4] |
| HOST-04 | 批量测试多台主机 | 2, 3, 4 | 03-WAVE[2-4] |
| SCRIPT-01 | 上传脚本到数据库 | 2, 3, 4 | 03-WAVE[2-4] |
| SCRIPT-02 | 解释器白名单 bash/sh/python3 | 2, 3, 4 | 03-WAVE[2-4] |
| SCRIPT-03 | 查看/编辑/删除脚本列表 | 2, 3, 4 | 03-WAVE[2-4] |

---

## Wave Architecture

```
Wave 1: pkg/crypto/aes.go
        └── AES-256-GCM encryption infrastructure (no dependencies)

Wave 2: models/credential.go, models/host.go, models/script.go, models/init.go
        └── Data models with GORM + soft deletes

Wave 3: services/credential_svc.go, services/host_svc.go, services/script_svc.go
        └── CRUD + connection testing + encryption logic

Wave 4: controllers/credential_ctrl.go, controllers/host_ctrl.go, controllers/script_ctrl.go
        routes/credentials.go, routes/hosts.go, routes/scripts.go
        └── HTTP API endpoints
```

---

## Success Criteria

1. 用户可以添加 SSH 密码凭证（名称+用户名+密码），密码使用 AES-256-GCM 加密存储
2. 用户可以添加 SSH 私钥凭证（名称+用户名+私钥内容），私钥使用 AES-256-GCM 加密存储
3. 用户可以查看/编辑/删除凭证列表（私钥内容不可见），凭证可被多主机共享
4. 用户可以添加 SSH 主机（名称+IP/主机名+端口+标签），并关联默认凭证
5. 用户可以测试单台主机连接，或批量测试多台主机连接状态
6. 用户可以上传脚本到数据库，支持 bash/sh/python3 解释器白名单
7. 用户可以查看/编辑/删除脚本列表

---

## Files to Create/Modify

### Wave 1 - Encryption Package
| File | Action | Description |
|------|--------|-------------|
| `pkg/crypto/aes.go` | CREATE | AES-256-GCM Encrypt/Decrypt |
| `pkg/crypto/aes_test.go` | CREATE | Unit tests for AES |

### Wave 2 - Data Models
| File | Action | Description |
|------|--------|-------------|
| `models/credential.go` | CREATE | Credential + HostCredential models |
| `models/host.go` | CREATE | Host model |
| `models/script.go` | CREATE | Script model |
| `models/init.go` | MODIFY | Add AutoMigrate for new models |

### Wave 3 - Service Layer
| File | Action | Description |
|------|--------|-------------|
| `services/credential_svc.go` | CREATE | Credential CRUD + encryption |
| `services/host_svc.go` | CREATE | Host CRUD + SSH connection test |
| `services/script_svc.go` | CREATE | Script CRUD + validation |

### Wave 4 - Controllers + Routes
| File | Action | Description |
|------|--------|-------------|
| `controllers/credential_ctrl.go` | CREATE | Credential HTTP handlers |
| `controllers/host_ctrl.go` | CREATE | Host HTTP handlers |
| `controllers/script_ctrl.go` | CREATE | Script HTTP handlers |
| `routes/credentials.go` | CREATE | Credential route registration |
| `routes/hosts.go` | CREATE | Host route registration |
| `routes/scripts.go` | CREATE | Script route registration |
| `routes/router.go` | MODIFY | Register new route groups |
| `config/config.go` | MODIFY | Add SSH and security config |

---

## Configuration Additions

```yaml
# config.yaml additions
ssh:
  maxConcurrency: 5
  timeout: 30  # seconds

security:
  aesKey: "${AES_KEY}"
```

---

## API Endpoints Summary

### Credentials
- `GET /api/v1/credentials` — List credentials (paginated)
- `GET /api/v1/credentials/:id` — Get credential detail
- `POST /api/v1/credentials` — Create credential
- `PUT /api/v1/credentials/:id` — Update credential
- `DELETE /api/v1/credentials/:id` — Delete credential

### Hosts
- `GET /api/v1/hosts` — List hosts (paginated)
- `GET /api/v1/hosts/:id` — Get host detail
- `POST /api/v1/hosts` — Create host
- `PUT /api/v1/hosts/:id` — Update host
- `DELETE /api/v1/hosts/:id` — Delete host
- `POST /api/v1/hosts/:id/test` — Test single host connection
- `POST /api/v1/hosts/batch-test` — Batch test hosts

### Scripts
- `GET /api/v1/scripts` — List scripts (paginated)
- `GET /api/v1/scripts/:id` — Get script detail (includes content)
- `POST /api/v1/scripts` — Create script
- `PUT /api/v1/scripts/:id` — Update script
- `DELETE /api/v1/scripts/:id` — Delete script

---

## Implementation Order

1. **Wave 1** — Encryption package (no dependencies, foundational)
2. **Wave 2** — Data models (requires Wave 1 for nothing, but depends on existing GORM patterns)
3. **Wave 3** — Service layer (uses Wave 1 crypto, Wave 2 models)
4. **Wave 4** — Controllers + Routes (uses Wave 3 services)

---

## Downstream Dependencies

Phase 4 (Service Layer & SSH Client) requires:
- `Credential` model for SSH authentication
- `Host` model for connection targets
- `Script` model for execution content
- `TestSSHConnection()` function from host service
- `BatchTestHosts()` function from host service

---

*Plan created: 2026-04-22*
