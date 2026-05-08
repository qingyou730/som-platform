package errors

// errorMessages is the authoritative error code to Chinese message mapping dictionary.
// This map is compiled into the binary, providing compile-time validation of error codes.
// Phase 25 will extend this with K8s/DB/Prometheus specific error codes.
var errorMessages = map[string]string{
	"ERR_INTERNAL_PANIC": "服务器内部错误，请稍后重试",
	"ERR_INTERNAL":       "系统内部错误，请稍后重试",
	"ERR_NOT_FOUND":     "请求的资源不存在",
	"ERR_BAD_REQUEST":   "请求参数无效",
	"ERR_UNAUTHORIZED":  "未授权访问",
	"ERR_FORBIDDEN":     "权限不足",
}

// GetErrorMessage retrieves the Chinese error message for a given error code.
// Returns the error code itself if not found in the dictionary.
func GetErrorMessage(code string) string {
	if msg, ok := errorMessages[code]; ok {
		return msg
	}
	return code
}
