package errors

import (
	"context"
	"errors"
	"net"
	"net/url"
	"strings"

	k8serr "k8s.io/apimachinery/pkg/api/errors"
	"gorm.io/gorm"
	"github.com/go-sql-driver/mysql"
)

// ==================== Network Error Base Normalization ====================

// NormalizeNetworkError is the base normalizer for connection-level errors per D-07, D-08.
// Used by Prometheus, Redis, and SSH as fallback for connection errors.
// Takes a prefix for the error code (e.g., "ERR_PROMETHEUS", "ERR_REDIS", "ERR_SSH").
func NormalizeNetworkError(cause error, requestID string, codePrefix string) *DomainError {
	if cause == nil {
		return nil
	}

	// Check for context cancellation
	if errors.Is(cause, context.Canceled) {
		return Wrap(cause, codePrefix+"_CANCELLED", "请求被取消", LayerExternal, requestID)
	}

	// Check for context deadline exceeded
	if errors.Is(cause, context.DeadlineExceeded) {
		return Wrap(cause, codePrefix+"_TIMEOUT", "请求超时", LayerExternal, requestID)
	}

	// Check URL errors
	var urlErr *url.Error
	if errors.As(cause, &urlErr) {
		if urlErr.Timeout() {
			return Wrap(cause, codePrefix+"_TIMEOUT", "连接超时", LayerExternal, requestID)
		}
		switch urlErr.Err.(type) {
		case *net.DNSError:
			return Wrap(cause, codePrefix+"_DNS_FAILED", "DNS解析失败", LayerExternal, requestID)
		case *net.OpError:
			opErr := urlErr.Err.(*net.OpError)
			switch opErr.Op {
			case "dial":
				if strings.Contains(opErr.Error(), "connection refused") {
					return Wrap(cause, codePrefix+"_CONNECTION_REFUSED", "连接被拒绝", LayerExternal, requestID)
				}
				return Wrap(cause, codePrefix+"_CONNECTION_FAILED", "连接失败", LayerExternal, requestID)
			case "read":
				return Wrap(cause, codePrefix+"_READ_FAILED", "读取失败", LayerExternal, requestID)
			case "write":
				return Wrap(cause, codePrefix+"_WRITE_FAILED", "写入失败", LayerExternal, requestID)
			}
		}
	}

	// Check error message patterns
	errMsg := cause.Error()
	if strings.Contains(errMsg, "connection refused") {
		return Wrap(cause, codePrefix+"_CONNECTION_REFUSED", "连接被拒绝", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "no such host") {
		return Wrap(cause, codePrefix+"_DNS_FAILED", "DNS解析失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "no route to host") {
		return Wrap(cause, codePrefix+"_NO_ROUTE", "无法到达主机", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "timeout") || strings.Contains(errMsg, "i/o timeout") {
		return Wrap(cause, codePrefix+"_TIMEOUT", "操作超时", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "broken pipe") || strings.Contains(errMsg, "connection reset") {
		return Wrap(cause, codePrefix+"_CONNECTION_RESET", "连接被重置", LayerExternal, requestID)
	}

	// Default: wrap with generic network error
	return Wrap(cause, codePrefix+"_UNKNOWN", "网络未知错误", LayerExternal, requestID)
}

// ==================== K8s Error Normalization (ERR-EXTERNAL-01) ====================

// NormalizeK8sError converts K8s client-go errors to DomainError per D-04.
// Uses k8serr.Is* predicates for type detection, wraps with Chinese messages.
func NormalizeK8sError(cause error, requestID string) *DomainError {
	if cause == nil {
		return nil
	}

	// Detect error type using k8serr predicates
	switch {
	case k8serr.IsNotFound(cause):
		return Wrap(cause, "ERR_K8S_NOT_FOUND", "请求的K8s资源不存在", LayerExternal, requestID)
	case k8serr.IsAlreadyExists(cause):
		return Wrap(cause, "ERR_K8S_ALREADY_EXISTS", "K8s资源已存在", LayerExternal, requestID)
	case k8serr.IsForbidden(cause):
		return Wrap(cause, "ERR_K8S_FORBIDDEN", "无权访问该K8s资源", LayerExternal, requestID)
	case k8serr.IsTimeout(cause):
		return Wrap(cause, "ERR_K8S_TIMEOUT", "K8s请求超时", LayerExternal, requestID)
	case k8serr.IsServiceUnavailable(cause):
		return Wrap(cause, "ERR_K8S_SERVICE_UNAVAILABLE", "K8s服务不可用", LayerExternal, requestID)
	case k8serr.IsInternalError(cause):
		return Wrap(cause, "ERR_K8S_INTERNAL", "K8s集群内部错误", LayerExternal, requestID)
	case k8serr.IsConflict(cause):
		return Wrap(cause, "ERR_K8S_CONFLICT", "K8s资源操作冲突", LayerExternal, requestID)
	case k8serr.IsUnauthorized(cause):
		return Wrap(cause, "ERR_K8S_UNAUTHORIZED", "K8s认证失败", LayerExternal, requestID)
	default:
		// Check for other K8s errors by error message patterns
		errMsg := cause.Error()
		if strings.Contains(errMsg, "connection refused") {
			return Wrap(cause, "ERR_K8S_CONNECTION_REFUSED", "K8s API Server连接被拒绝", LayerExternal, requestID)
		}
		if strings.Contains(errMsg, "no route to host") {
			return Wrap(cause, "ERR_K8S_NO_ROUTE", "无法到达K8s API Server", LayerExternal, requestID)
		}
		// Default: wrap with generic K8s error
		return Wrap(cause, "ERR_K8S_UNKNOWN", "K8s操作失败", LayerExternal, requestID)
	}
}

// ==================== GORM Error Normalization (ERR-EXTERNAL-02) ====================

// NormalizeGORMError converts GORM errors to DomainError per D-09, D-10.
// Uses errors.Is() for RecordNotFound, MySQL error codes for violations.
func NormalizeGORMError(cause error, requestID string) *DomainError {
	if cause == nil {
		return nil
	}

	// Check GORM built-in errors first using errors.Is (D-10)
	if errors.Is(cause, gorm.ErrRecordNotFound) {
		return Wrap(cause, "ERR_NOT_FOUND", "请求的资源不存在", LayerExternal, requestID)
	}

	// Check MySQL-specific errors via errors.As
	var mysqlErr *mysql.MySQLError
	if errors.As(cause, &mysqlErr) {
		switch mysqlErr.Number {
		case 1062: // Duplicate entry
			return Wrap(cause, "ERR_CONFLICT", "数据已存在，冲突", LayerExternal, requestID)
		case 1451, 1452: // Foreign key constraint violations
			return Wrap(cause, "ERR_BAD_REQUEST", "数据关联错误", LayerExternal, requestID)
		}
	}

	// Check for other common database errors by message pattern
	errMsg := cause.Error()
	if strings.Contains(errMsg, "duplicate key") || strings.Contains(errMsg, "duplicate entry") {
		return Wrap(cause, "ERR_CONFLICT", "数据已存在，冲突", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "foreign key constraint") {
		return Wrap(cause, "ERR_BAD_REQUEST", "数据关联错误", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "cannot be null") || strings.Contains(errMsg, "incorrect integer") {
		return Wrap(cause, "ERR_BAD_REQUEST", "数据格式错误", LayerExternal, requestID)
	}

	// Default: wrap with generic DB error
	return Wrap(cause, "ERR_DB_ERROR", "数据库操作失败", LayerExternal, requestID)
}

// ==================== Prometheus Error Normalization (ERR-EXTERNAL-03) ====================

// NormalizePrometheusError converts Prometheus client errors to DomainError per D-05, D-06.
// Handles connection errors, query errors, and HTTP errors. Uses NormalizeNetworkError as fallback.
func NormalizePrometheusError(cause error, requestID string) *DomainError {
	if cause == nil {
		return nil
	}

	// Check for context deadline exceeded
	if errors.Is(cause, context.DeadlineExceeded) {
		return Wrap(cause, "ERR_PROMETHEUS_TIMEOUT", "Prometheus查询超时", LayerExternal, requestID)
	}

	// Check for URL-related errors (connection, DNS, timeout)
	var urlErr *url.Error
	if errors.As(cause, &urlErr) {
		if urlErr.Timeout() {
			return Wrap(cause, "ERR_PROMETHEUS_TIMEOUT", "Prometheus连接超时", LayerExternal, requestID)
		}
		switch urlErr.Err.(type) {
		case *net.DNSError:
			return Wrap(cause, "ERR_PROMETHEUS_DNS_FAILED", "Prometheus DNS解析失败", LayerExternal, requestID)
		case *net.OpError:
			opErr := urlErr.Err.(*net.OpError)
			if opErr.Op == "dial" {
				return Wrap(cause, "ERR_PROMETHEUS_CONNECTION_FAILED", "Prometheus连接失败", LayerExternal, requestID)
			}
			if opErr.Op == "read" {
				return Wrap(cause, "ERR_PROMETHEUS_READ_FAILED", "Prometheus读取失败", LayerExternal, requestID)
			}
		}
	}

	// Check error message patterns
	errMsg := cause.Error()
	if strings.Contains(errMsg, "connection refused") {
		return Wrap(cause, "ERR_PROMETHEUS_CONNECTION_FAILED", "Prometheus连接失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "no such host") || strings.Contains(errMsg, "server misbehaving") {
		return Wrap(cause, "ERR_PROMETHEUS_CONNECTION_FAILED", "Prometheus连接失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "query error") || strings.Contains(errMsg, "bad_response") {
		return Wrap(cause, "ERR_PROMETHEUS_QUERY_ERROR", "Prometheus查询错误", LayerExternal, requestID)
	}

	// Default: use network error normalizer
	return NormalizeNetworkError(cause, requestID, "ERR_PROMETHEUS")
}

// ==================== Redis Error Normalization (ERR-EXTERNAL-05) ====================

// NormalizeRedisError converts Redis client errors to DomainError per D-07.
// Reuses NormalizeNetworkError for connection-level errors.
func NormalizeRedisError(cause error, requestID string) *DomainError {
	if cause == nil {
		return nil
	}

	// Check for context deadline exceeded
	if errors.Is(cause, context.DeadlineExceeded) {
		return Wrap(cause, "ERR_REDIS_TIMEOUT", "Redis操作超时", LayerExternal, requestID)
	}

	// Check error message patterns specific to Redis
	errMsg := cause.Error()
	if strings.Contains(errMsg, "redis: client is closed") || strings.Contains(errMsg, "connection closed") {
		return Wrap(cause, "ERR_REDIS_CONNECTION_FAILED", "Redis连接失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "i/o timeout") || strings.Contains(errMsg, "read timeout") {
		return Wrap(cause, "ERR_REDIS_TIMEOUT", "Redis读取超时", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "EXECABORT") || strings.Contains(errMsg, "MULTI") {
		return Wrap(cause, "ERR_REDIS_EXEC_ERROR", "Redis事务执行错误", LayerExternal, requestID)
	}

	// Default: use network error normalizer
	return NormalizeNetworkError(cause, requestID, "ERR_REDIS")
}

// ==================== SSH Error Normalization (ERR-EXTERNAL-04) ====================

// NormalizeSSHError converts SSH client errors to DomainError per D-08.
// Reuses NormalizeNetworkError for connection-level errors.
func NormalizeSSHError(cause error, requestID string) *DomainError {
	if cause == nil {
		return nil
	}

	// Check for context deadline exceeded
	if errors.Is(cause, context.DeadlineExceeded) {
		return Wrap(cause, "ERR_SSH_TIMEOUT", "SSH连接超时", LayerExternal, requestID)
	}

	// Check error message patterns specific to SSH
	errMsg := cause.Error()
	if strings.Contains(errMsg, "cannot dial") || strings.Contains(errMsg, "connection refused") {
		return Wrap(cause, "ERR_SSH_CONNECTION_FAILED", "SSH连接失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "auth") && (strings.Contains(errMsg, "failed") || strings.Contains(errMsg, "permission")) {
		return Wrap(cause, "ERR_SSH_AUTH_FAILED", "SSH认证失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "handshake") || strings.Contains(errMsg, "key exchange") {
		return Wrap(cause, "ERR_SSH_HANDSHAKE_FAILED", "SSH握手失败", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "no route to host") || strings.Contains(errMsg, "host is down") {
		return Wrap(cause, "ERR_SSH_NO_ROUTE", "无法到达SSH主机", LayerExternal, requestID)
	}
	if strings.Contains(errMsg, "timeout") || strings.Contains(errMsg, "i/o deadline") {
		return Wrap(cause, "ERR_SSH_TIMEOUT", "SSH连接超时", LayerExternal, requestID)
	}

	// Default: use network error normalizer
	return NormalizeNetworkError(cause, requestID, "ERR_SSH")
}
