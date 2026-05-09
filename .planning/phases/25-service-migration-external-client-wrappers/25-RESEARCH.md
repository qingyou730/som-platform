# Phase 25 Research: External Client Error Normalization

**Gathered:** 2026-05-09
**Phase:** 25-Service Migration — External Client Wrappers

---

## External Client Error Types

### 1. K8s client-go Errors (`k8s.io/apimachinery/pkg/api/errors`)

The K8s client-go library provides standard error predicates via `k8serr` package:

| Error Type | Detection Function | DomainError Code | Chinese Message |
|------------|-------------------|------------------|----------------|
| Not Found | `k8serr.IsNotFound(err)` | `ERR_K8S_NOT_FOUND` | 请求的K8s资源不存在 |
| Already Exists | `k8serr.IsAlreadyExists(err)` | `ERR_K8S_ALREADY_EXISTS` | K8s资源已存在 |
| Forbidden | `k8serr.IsForbidden(err)` | `ERR_K8S_FORBIDDEN` | 无权访问该K8s资源 |
| Timeout | `k8serr.IsTimeout(err)` | `ERR_K8S_TIMEOUT` | K8s请求超时 |
| Service Unavailable | `k8serr.IsServiceUnavailable(err)` | `ERR_K8S_SERVICE_UNAVAILABLE` | K8s服务不可用 |
| Internal Error | `k8serr.IsInternalError(err)` | `ERR_K8S_INTERNAL` | K8s集群内部错误 |
| Conflict | `k8serr.IsConflict(err)` | `ERR_K8S_CONFLICT` | K8s资源操作冲突 |
| Unauthorized | `k8serr.IsUnauthorized(err)` | `ERR_K8S_UNAUTHORIZED` | K8s认证失败 |

**Implementation approach (per D-04):**
```go
import k8serr "k8s.io/apimachinery/pkg/api/errors"

if k8serr.IsNotFound(err) {
    return errors.Wrap(err, "ERR_K8S_NOT_FOUND", "请求的K8s资源不存在", LayerExternal, requestID)
}
```

**Error chain preservation:** Use `errors.Is(err, target)` for chain checking, but detect type via `k8serr.Is*` predicates for accuracy.

---

### 2. GORM Errors (`gorm.io/gorm`)

GORM v2 uses standard `errors.Is()` for error checking:

| Error Type | Detection | DomainError Code | Chinese Message |
|------------|-----------|------------------|----------------|
| Record Not Found | `errors.Is(err, gorm.ErrRecordNotFound)` | `ERR_NOT_FOUND` | 请求的资源不存在 |
| Unique Violation | `strings.Contains(err.Error(), "Duplicate entry")` + MySQL err num 1062 | `ERR_CONFLICT` | 数据已存在，冲突 |
| Foreign Key Violation | `strings.Contains(err.Error(), "foreign key constraint")` | `ERR_BAD_REQUEST` | 数据关联错误 |

**MySQL error codes for violation detection:**
- Error 1062: Duplicate entry (UniqueViolation)
- Error 1452: Cannot add or update child row (ForeignKeyViolation)
- Error 1451: Cannot delete parent row (ForeignKeyViolation)

**Implementation approach (per D-09, D-10):**
```go
import (
    "gorm.io/gorm"
    "github.com/go-sql-driver/mysql"
)

func NormalizeGORMError(err error, requestID string) *DomainError {
    if err == nil {
        return nil
    }

    if errors.Is(err, gorm.ErrRecordNotFound) {
        return Wrap(err, "ERR_NOT_FOUND", "请求的资源不存在", LayerExternal, requestID)
    }

    // Check MySQL-specific errors
    var mysqlErr *mysql.MySQLError
    if errors.As(err, &mysqlErr) {
        switch mysqlErr.Number {
        case 1062:
            return Wrap(err, "ERR_CONFLICT", "数据已存在，冲突", LayerExternal, requestID)
        case 1451, 1452:
            return Wrap(err, "ERR_BAD_REQUEST", "数据关联错误", LayerExternal, requestID)
        }
    }

    // Default to internal error
    return Wrap(err, "ERR_INTERNAL", "数据库操作失败", LayerExternal, requestID)
}
```

---

### 3. Prometheus Client Errors (`pkg/monitoring/prometheus.go`)

Current implementation uses `http.Client{Timeout: 10 * time.Second}` without context. Error patterns:

| Error Type | Detection | DomainError Code | Chinese Message |
|------------|-----------|------------------|----------------|
| Connection Failed | `url.Error` with timeout | `ERR_PROMETHEUS_CONNECTION_FAILED` | Prometheus连接失败 |
| Query Error | HTTP 400/422 + "execution" in body | `ERR_PROMETHEUS_QUERY_ERROR` | Prometheus查询错误 |
| Timeout | `url.Error.Timeout()` | `ERR_PROMETHEUS_TIMEOUT` | Prometheus查询超时 |
| HTTP Error | HTTP 4xx/5xx | `ERR_PROMETHEUS_HTTP_ERROR` | Prometheus请求失败 |

**Implementation approach (per D-05, D-06):**
```go
// Modify PrometheusClient to accept context and inject it into requests
func (c *PrometheusClient) QueryInstant(ctx context.Context, query string) (*QueryResult, error) {
    req, err := http.NewRequestWithContext(ctx, "GET", urlStr, nil)
    if err != nil {
        return nil, err
    }
    resp, err := c.client.Do(req)
    // Normalize errors via NormalizeNetworkError
}

// Error detection via response body parsing
type PrometheusError struct {
    Status    string `json:"status"`
    ErrorType string `json:"errorType,omitempty"`
    Error     string `json:"error,omitempty"`
}
```

---

### 4. Redis Errors (`github.com/redis/go-redis/v9`)

go-redis v9 returns structured errors:

| Error Type | Detection | DomainError Code | Chinese Message |
|------------|-----------|------------------|----------------|
| Connection Timeout | `errors.Is(err, redis.ErrClosed)` + context | `ERR_REDIS_TIMEOUT` | Redis连接超时 |
| Read Timeout | `url.Error.Timeout()` on underlying conn | `ERR_REDIS_TIMEOUT` | Redis读取超时 |
| Exec Error | `err.Error()` contains "EXECABORT" | `ERR_REDIS_EXEC_ERROR` | Redis执行错误 |
| Connection Failed | `errors.Is(err, context.DeadlineExceeded)` | `ERR_REDIS_CONNECTION_FAILED` | Redis连接失败 |

**Implementation approach (per D-07):**
```go
import "github.com/redis/go-redis/v9"

func NormalizeRedisError(err error, requestID string) *DomainError {
    if err == nil {
        return nil
    }

    if errors.Is(err, context.DeadlineExceeded) {
        return Wrap(err, "ERR_REDIS_TIMEOUT", "Redis操作超时", LayerExternal, requestID)
    }

    if err.Error() == "redis: client is closed" {
        return Wrap(err, "ERR_REDIS_CONNECTION_FAILED", "Redis连接失败", LayerExternal, requestID)
    }

    // Default: use NormalizeNetworkError for connection-related
    return NormalizeNetworkError(err, requestID, "ERR_REDIS")
}
```

---

### 5. SSH Errors (`golang.org/x/crypto/ssh`)

SSH errors from `ssh.Dial` and `session.Run`:

| Error Type | Detection | DomainError Code | Chinese Message |
|------------|-----------|------------------|----------------|
| Connection Failed | `err.Error()` contains "cannot dial" | `ERR_SSH_CONNECTION_FAILED` | SSH连接失败 |
| Auth Failed | `err.Error()` contains "auth" | `ERR_SSH_AUTH_FAILED` | SSH认证失败 |
| Timeout | `errors.Is(err, context.DeadlineExceeded)` | `ERR_SSH_TIMEOUT` | SSH连接超时 |
| Handshake Failed | `err.Error()` contains "handshake" | `ERR_SSH_HANDSHAKE_FAILED` | SSH握手失败 |

**Implementation approach (per D-08):**
```go
import "golang.org/x/crypto/ssh"

func NormalizeSSHError(err error, requestID string) *DomainError {
    if err == nil {
        return nil
    }

    if errors.Is(err, context.DeadlineExceeded) {
        return Wrap(err, "ERR_SSH_TIMEOUT", "SSH连接超时", LayerExternal, requestID)
    }

    errStr := err.Error()
    if strings.Contains(errStr, "cannot dial") {
        return Wrap(err, "ERR_SSH_CONNECTION_FAILED", "SSH连接失败", LayerExternal, requestID)
    }
    if strings.Contains(errStr, "auth") {
        return Wrap(err, "ERR_SSH_AUTH_FAILED", "SSH认证失败", LayerExternal, requestID)
    }
    if strings.Contains(errStr, "handshake") {
        return Wrap(err, "ERR_SSH_HANDSHAKE_FAILED", "SSH握手失败", LayerExternal, requestID)
    }

    // Default: use NormalizeNetworkError
    return NormalizeNetworkError(err, requestID, "ERR_SSH")
}
```

---

### 6. Network Error Base (`NormalizeNetworkError`)

Prometheus/SSH/Redis share connection-level errors. Per D-07, D-08, they all reuse `NormalizeNetworkError`:

| Error Type | Detection | DomainError Code | Chinese Message |
|------------|-----------|------------------|----------------|
| Connection Refused | `err.Error()` contains "connection refused" | `ERR_CONNECTION_REFUSED` | 目标服务拒绝连接 |
| DNS Resolution | `err.Error()` contains "no such host" | `ERR_DNS_RESOLUTION_FAILED` | DNS解析失败 |
| Timeout (generic) | `errors.Is(err, context.DeadlineExceeded)` | `ERR_TIMEOUT` | 请求超时 |
| No Route to Host | `err.Error()` contains "no route to host" | `ERR_NO_ROUTE` | 无法到达目标主机 |
| Unknown Network | fallback | `ERR_NETWORK_UNKNOWN` | 网络未知错误 |

---

## File Changes Summary

### New Files
- `pkg/errors/normalizer.go` — External client error normalization functions
- `pkg/errors/normalizer_external.go` — K8s, GORM, Prometheus, Redis, SSH normalizers (split for clarity)

### Modified Files
- `pkg/errors/messages.go` — Add new error codes for all external clients

### Service Layer Updates (Plan 25-02)
- `services/workload_service.go` — Add ctx parameter, use normalizers
- `services/hpa_service.go` — Add ctx parameter, use normalizers
- `services/execution_svc.go` — Add ctx parameter, use Redis normalizer
- `pkg/monitoring/prometheus.go` — Add context parameter to methods, use normalizers
- `services/ssh_executor.go` — Use SSH normalizer

### Controller Updates (Plan 25-02)
- `controllers/workload_controller.go` — Pass `c.Request.Context()` to service methods
- `controllers/k8s_controller.go` — Pass `ctx.Request.Context()` to service methods
- `controllers/hpa_controller.go` — (if exists) Pass context

---

## Error Code Naming Convention

Per `ERR-FOUNDATION-06`:
```
ERR_{CATEGORY}_{SUBDOMAIN}_{CODE}
```

| Category | Subdomain | Examples |
|----------|-----------|---------|
| K8s | K8S | `ERR_K8S_NOT_FOUND`, `ERR_K8S_FORBIDDEN` |
| Database | DB | `ERR_DB_NOT_FOUND`, `ERR_DB_CONFLICT` |
| Prometheus | PROMETHEUS | `ERR_PROMETHEUS_TIMEOUT` |
| Redis | REDIS | `ERR_REDIS_TIMEOUT`, `ERR_REDIS_CONNECTION_FAILED` |
| SSH | SSH | `ERR_SSH_AUTH_FAILED`, `ERR_SSH_CONNECTION_FAILED` |
| Network | (none) | `ERR_CONNECTION_REFUSED`, `ERR_TIMEOUT` |

---

## References

- Phase 23 context: `pkg/errors/domain_error.go` (DomainError struct)
- Phase 23 context: `pkg/errors/messages.go` (errorMessages map)
- K8s client-go: `k8s.io/apimachinery/pkg/api/errors`
- GORM v2: `gorm.io/gorm`, `github.com/go-sql-driver/mysql`
- go-redis v9: `github.com/redis/go-redis/v9`
- SSH: `golang.org/x/crypto/ssh`
