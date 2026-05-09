package errors

// errorMessages is the authoritative error code to Chinese message mapping dictionary.
// This map is compiled into the binary, providing compile-time validation of error codes.
var errorMessages = map[string]string{
	// Base errors
	"ERR_INTERNAL_PANIC": "服务器内部错误，请稍后重试",
	"ERR_INTERNAL":       "系统内部错误，请稍后重试",
	"ERR_NOT_FOUND":      "请求的资源不存在",
	"ERR_BAD_REQUEST":     "请求参数无效",
	"ERR_UNAUTHORIZED":   "未授权访问",
	"ERR_FORBIDDEN":      "权限不足",

	// Phase 25: K8s errors (ERR-EXTERNAL-01)
	"ERR_K8S_NOT_FOUND":            "请求的K8s资源不存在",
	"ERR_K8S_ALREADY_EXISTS":       "K8s资源已存在",
	"ERR_K8S_FORBIDDEN":            "无权访问该K8s资源",
	"ERR_K8S_TIMEOUT":              "K8s请求超时",
	"ERR_K8S_SERVICE_UNAVAILABLE":  "K8s服务不可用",
	"ERR_K8S_INTERNAL":             "K8s集群内部错误",
	"ERR_K8S_CONFLICT":             "K8s资源操作冲突",
	"ERR_K8S_UNAUTHORIZED":         "K8s认证失败",
	"ERR_K8S_CONNECTION_REFUSED":  "K8s API Server连接被拒绝",
	"ERR_K8S_NO_ROUTE":             "无法到达K8s API Server",
	"ERR_K8S_UNKNOWN":              "K8s操作失败",

	// Phase 25: Database/GORM errors (ERR-EXTERNAL-02)
	"ERR_CONFLICT": "数据已存在，冲突",
	"ERR_DB_ERROR": "数据库操作失败",

	// Phase 25: Prometheus errors (ERR-EXTERNAL-03)
	"ERR_PROMETHEUS_TIMEOUT":           "Prometheus查询超时",
	"ERR_PROMETHEUS_CONNECTION_FAILED": "Prometheus连接失败",
	"ERR_PROMETHEUS_DNS_FAILED":       "Prometheus DNS解析失败",
	"ERR_PROMETHEUS_READ_FAILED":       "Prometheus读取失败",
	"ERR_PROMETHEUS_QUERY_ERROR":       "Prometheus查询错误",

	// Phase 25: Redis errors (ERR-EXTERNAL-05)
	"ERR_REDIS_TIMEOUT":       "Redis操作超时",
	"ERR_REDIS_CONNECTION_FAILED": "Redis连接失败",
	"ERR_REDIS_READ_FAILED":   "Redis读取失败",
	"ERR_REDIS_WRITE_FAILED":  "Redis写入失败",
	"ERR_REDIS_EXEC_ERROR":     "Redis事务执行错误",

	// Phase 25: SSH errors (ERR-EXTERNAL-04)
	"ERR_SSH_TIMEOUT":          "SSH连接超时",
	"ERR_SSH_CONNECTION_FAILED": "SSH连接失败",
	"ERR_SSH_AUTH_FAILED":      "SSH认证失败",
	"ERR_SSH_HANDSHAKE_FAILED": "SSH握手失败",
	"ERR_SSH_NO_ROUTE":         "无法到达SSH主机",
}

// GetErrorMessage retrieves the Chinese error message for a given error code.
// Returns the error code itself if not found in the dictionary.
func GetErrorMessage(code string) string {
	if msg, ok := errorMessages[code]; ok {
		return msg
	}
	return code
}
