# Milestones

## v1.1 自动化运维触发 (Shipped: 2026-04-27)

**Phases completed:** 4 phases, 15 plans, 43 tasks

**Key accomplishments:**

- AES-256-GCM encryption/decryption package using Go standard library crypto/aes + crypto/cipher, providing authenticated encryption for SSH credential storage
- GORM models for SSH credentials, hosts, and scripts with soft deletes, many-to-many relationships, and validation
- Service layer for SSH credentials, hosts, and scripts with AES-256-GCM encryption and SSH connection testing
- HTTP controllers and JWT-protected routes for SSH credentials, hosts, and scripts with full CRUD and connection testing
- 1. [Rule 3 - Blocking Fix] Fixed sonyflake type name
- SSH executor and Redis queue worker for async script execution with state tracking and admin-only submit/cancel permissions
- Goroutine pool parallel execution with semaphore-based concurrency control (maxConcurrent=5), enabling concurrent SSH script execution across multiple hosts
- WebSocket JWT authentication enforced via token query/header, maxConcurrent wired from config.SSH.MaxConcurrency
- Typed operations API client with credential/host/script/execution functions, WebSocket hook for real-time execution logs, and Operations menu group registered in sidebar
- CredentialsPage with table listing SSH credentials and CredentialModal for add/edit forms supporting password and private key types
- Host list page with table, connection test, and CRUD actions via modal form
- ScriptsPage with table listing scripts and ScriptModal for adding/editing automation scripts with interpreter selection (bash/sh/python3)
- Execution history list, detail page with WebSocket real-time output streaming, and structured per-host output cards

---
