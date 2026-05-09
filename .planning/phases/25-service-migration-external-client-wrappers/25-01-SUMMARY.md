---
phase: "25"
plan: "01"
type: "execute"
wave: 1
subsystem: "pkg/errors"
tags:
  - "external-client"
  - "error-normalization"
  - "k8s"
  - "gorm"
  - "prometheus"
  - "redis"
  - "ssh"
dependency_graph:
  requires: []
  provides:
    - "NormalizeK8sError"
    - "NormalizeGORMError"
    - "NormalizePrometheusError"
    - "NormalizeRedisError"
    - "NormalizeSSHError"
    - "NormalizeNetworkError"
  affects:
    - "services/workload_service.go"
    - "services/hpa_service.go"
    - "pkg/monitoring/prometheus.go"
tech_stack:
  added:
    - "k8s.io/apimachinery/pkg/api/errors"
    - "gorm.io/gorm"
    - "github.com/go-sql-driver/mysql"
  patterns:
    - "External client error normalization via dedicated normalizer functions"
    - "DomainError with LayerExternal for all external client errors"
    - "Chinese user-facing messages via errorMessages map"
key_files:
  created:
    - "pkg/errors/normalizer_external.go"
  modified:
    - "pkg/errors/messages.go"
decisions:
  - "NormalizeNetworkError defined first as base helper for Prometheus/Redis/SSH"
  - "K8s errors use k8serr.Is* predicates for type detection"
  - "GORM errors use errors.Is() for RecordNotFound, errors.As() for MySQL errors"
  - "All external errors use LayerExternal to distinguish from internal errors"
---

# Phase 25 Plan 01: External Client Error Normalizers - Summary

## One-liner

为 K8s、GORM、Prometheus、Redis、SSH 客户端错误创建统一归一化函数，将原始错误转换为带中文消息的 DomainError。

## Task Completion

| Task | Name | Status | Commit | Files |
|------|------|--------|--------|-------|
| 1 | Create normalizer_external.go | COMPLETE | - | pkg/errors/normalizer_external.go |
| 2 | Extend messages.go | COMPLETE | - | pkg/errors/messages.go |

## Verification

- `go build ./pkg/errors/` - PASSED
- `go vet ./pkg/errors/` - PASSED

## Created Functions

All 6 normalizer functions implemented in `pkg/errors/normalizer_external.go`:

1. **NormalizeNetworkError** - 网络错误基础归一化器 (第20行)
   - 被 Prometheus/Redis/SSH 共用
   - 处理 context cancellation/timeout、URL errors、DNS errors、connection refused/reset

2. **NormalizeK8sError** - K8s client-go 错误归一化 (第86行)
   - 使用 k8serr.Is* predicates 检测错误类型
   - 支持: NotFound、AlreadyExists、Forbidden、Timeout、ServiceUnavailable、InternalError、Conflict、Unauthorized

3. **NormalizeGORMError** - GORM/数据库错误归一化 (第127行)
   - 使用 errors.Is() 检测 gorm.ErrRecordNotFound
   - 使用 errors.As() 检测 MySQL error (1062 duplicate, 1451/1452 foreign key)

4. **NormalizePrometheusError** - Prometheus 错误归一化 (第168行)
   - 处理连接超时、DNS 解析、查询错误
   - 使用 NormalizeNetworkError 作为 fallback

5. **NormalizeRedisError** - Redis 错误归一化 (第218行)
   - 处理连接失败、超时、事务错误
   - 使用 NormalizeNetworkError 作为 fallback

6. **NormalizeSSHError** - SSH 错误归一化 (第248行)
   - 处理连接失败、认证失败、握手失败、超时
   - 使用 NormalizeNetworkError 作为 fallback

## Error Codes Added

### K8s Errors (ERR-EXTERNAL-01)
- ERR_K8S_NOT_FOUND, ERR_K8S_ALREADY_EXISTS, ERR_K8S_FORBIDDEN
- ERR_K8S_TIMEOUT, ERR_K8S_SERVICE_UNAVAILABLE, ERR_K8S_INTERNAL
- ERR_K8S_CONFLICT, ERR_K8S_UNAUTHORIZED
- ERR_K8S_CONNECTION_REFUSED, ERR_K8S_NO_ROUTE, ERR_K8S_UNKNOWN

### Database Errors (ERR-EXTERNAL-02)
- ERR_CONFLICT, ERR_DB_ERROR

### Prometheus Errors (ERR-EXTERNAL-03)
- ERR_PROMETHEUS_TIMEOUT, ERR_PROMETHEUS_CONNECTION_FAILED
- ERR_PROMETHEUS_DNS_FAILED, ERR_PROMETHEUS_READ_FAILED, ERR_PROMETHEUS_QUERY_ERROR

### Redis Errors (ERR-EXTERNAL-05)
- ERR_REDIS_TIMEOUT, ERR_REDIS_CONNECTION_FAILED
- ERR_REDIS_READ_FAILED, ERR_REDIS_WRITE_FAILED, ERR_REDIS_EXEC_ERROR

### SSH Errors (ERR-EXTERNAL-04)
- ERR_SSH_TIMEOUT, ERR_SSH_CONNECTION_FAILED, ERR_SSH_AUTH_FAILED
- ERR_SSH_HANDSHAKE_FAILED, ERR_SSH_NO_ROUTE

## Deviations from Plan

None - plan executed exactly as written.

## Threat Flags

None - all error messages are Chinese user-facing text; original errors stored in Cause field (not exposed via Error()).

## Self-Check: PASSED

- [x] pkg/errors/normalizer_external.go exists with 6 normalizer functions
- [x] pkg/errors/messages.go updated with all new error codes
- [x] go build ./pkg/errors/ compiles without errors
- [x] go vet ./pkg/errors/ passes without issues
