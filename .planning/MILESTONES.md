# Milestones

## v1.3 用户管理与注册审批 (Shipped: 2026-04-29)

**Phases completed:** 14 phases, 52 plans, 128 tasks

**Key accomplishments:**

- Database migrations for servers/services/alerts tables, Prometheus client for metric queries, and Alertmanager webhook processing
- REST API controllers for monitoring/alert/asset management plus SSE real-time push service
- Frontend monitoring dashboard with metric cards, environment selector, and Grafana integration
- Alert management page with filtering, acknowledge/resolve actions, and real-time SSE updates
- Asset management frontend with ServerTable, ServiceTable, TagManager, and tabbed overview page
- Helm Chart for Kubernetes deployment with health checks, HPA autoscaling, and ConfigMap/Secret configuration management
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
- ClusterService encrypts kubeconfig with AES-256-GCM before DB storage, provides CRUD + connectivity testing
- ClusterRegistry.GetClientset loads from DB and caches clientset; ClusterFormModal has Test button for pre-save kubeconfig validation
- ClusterUser model with ListClustersWithAuth filtering - admin users see all clusters, non-admin users see only granted clusters via ClusterUser mapping
- WorkloadService and response types for Kubernetes workload management with client-go
- WorkloadController, route registration, and main router integration
- HPA service and types for Kubernetes Horizontal Pod Autoscaler management with List/Detail/Update operations
- HPAController and HPA routes created, integrated into router. HPA-01, HPA-02, HPA-03, HPA-04 HTTP layer complete.
- HPA service layer with interface-based mocking using IClusterRegistry interface and fake kubernetes clients
- Plan:
- Workload list pages: ClusterOverview with stats + node table, Pod/Deployment/Service/ConfigMap/Secret list pages with namespace filtering
- K8s detail pages (Pod/Deployment/HPA) with LogViewer SSE modal for container log streaming
- All 10 K8s page components wired to routes, replacing placeholder divs in App.tsx
- User status field with pending/approved/rejected constants, UserApprovalRecord audit trail, RefreshTokenService with Redis storage, and CasbinService cache invalidation
- Complete JWT 24-hour auth with refresh token rotation, httpOnly cookie, and admin force logout
- Fix users table missing status column and add UserApprovalRecord to AutoMigrate
- Implement proper refresh token rotation - revoke old token, generate new token, set new cookie
- User registration approval flow: Status=pending on register, ListPendingUsers/ApproveUser/RejectUser service methods with transaction-based approval records
- Added seedAdminUser function to ensure admin@som.com has admin role on startup
- Pending users approval UI with TanStack Query hooks, table, and approve/reject Modal
- Announcement data models and service layer: GORM Announcement + UserAnnouncementRead with soft delete, AnnouncementService with idempotent MarkAsRead via ON DUPLICATE KEY UPDATE
- 1. [Rule 3 - Blocking] Removed unused services import in announcement_routes.go
- AnnouncementBanner with priority colors and urgent Modal acknowledgment for Dashboard display

---

## v1.2 K8s 集群管理 (Shipped: 2026-04-28)

**Phases completed:** 4 phases, 14 plans, 37 tasks

**Key accomplishments:**

- ClusterService encrypts kubeconfig with AES-256-GCM before DB storage, provides CRUD + connectivity testing
- ClusterRegistry.GetClientset loads from DB and caches clientset; ClusterFormModal has Test button for pre-save kubeconfig validation
- ClusterUser model with ListClustersWithAuth filtering - admin users see all clusters, non-admin users see only granted clusters via ClusterUser mapping
- WorkloadService and response types for Kubernetes workload management with client-go
- WorkloadController, route registration, and main router integration
- HPA service and types for Kubernetes Horizontal Pod Autoscaler management with List/Detail/Update operations
- HPAController and HPA routes created, integrated into router. HPA-01, HPA-02, HPA-03, HPA-04 HTTP layer complete.
- HPA service layer with interface-based mocking using IClusterRegistry interface and fake kubernetes clients
- Plan:
- Workload list pages: ClusterOverview with stats + node table, Pod/Deployment/Service/ConfigMap/Secret list pages with namespace filtering
- K8s detail pages (Pod/Deployment/HPA) with LogViewer SSE modal for container log streaming
- All 10 K8s page components wired to routes, replacing placeholder divs in App.tsx

---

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
