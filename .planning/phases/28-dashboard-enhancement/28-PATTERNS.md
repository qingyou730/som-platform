# Phase 28: 仪表盘增强 - Pattern Map

**Mapped:** 2026-05-11
**Files analyzed:** 7 (5 new, 2 modified)
**Analogs found:** 7 / 7

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `middleware/online_tracker.go` | middleware | event-driven | `middleware/audit.go` | exact |
| `services/dashboard_svc.go` | service | CRUD + Redis | `services/pubsub_service.go` | role-match |
| `controllers/dashboard_controller.go` | controller | request-response | `controllers/monitoring_controller.go` | role-match |
| `routes/dashboard_routes.go` | route | request-response | `routes/monitoring.go` | exact |
| `frontend/src/api/dashboard.ts` | API client | request-response | `frontend/src/api/operations.ts` | exact |
| `routes/router.go` (MODIFY) | route | request-response | `routes/router.go` | self |
| `frontend/src/pages/DashboardPage.tsx` (MODIFY) | component | request-response | `frontend/src/pages/DashboardPage.tsx` | self |

---

## Pattern Assignments

### `middleware/online_tracker.go` (middleware, event-driven/goroutine)

**Analog:** `middleware/audit.go` (lines 34-65)

**Imports pattern** (lines 1-15 from audit.go):
```go
import (
    "bytes"
    "io"
    "net/http"
    "time"

    "som-platform/models"
    "som-platform/pkg/logger"

    "github.com/gin-gonic/gin"
    "go.uber.org/zap"
    "gorm.io/gorm"
)
```

**Async goroutine pattern for fire-and-forget middleware** (lines 34-65 from audit.go):
```go
go func() {
    userId, _ := c.Get("userId")
    var uid uint
    if id, ok := userId.(uint); ok {
        uid = id
    }
    // ... work using context.Background() not c.Request.Context()
    if err := db.Create(&auditLog).Error; err != nil {
        logger.L().Error("audit log: failed to write", zap.Error(err))
    }
}()
```

**Key pattern:** Use `context.Background()` in goroutine (NOT `c.Request.Context()` which cancels on response sent). Extract userId from `c.Get("userId")` after `c.Next()`.

---

### `services/dashboard_svc.go` (service, CRUD + Redis caching)

**Analog:** `services/pubsub_service.go` (Redis patterns), `services/execution_svc.go` (status enums, context usage)

**Redis client initialization pattern** (from pubsub_service.go lines 20-27):
```go
type PubSubService struct {
    redis *redis.Client
}

func NewPubSubService(redisClient *redis.Client) *PubSubService {
    return &PubSubService{redis: redisClient}
}
```

**Redis Get/Set with TTL pattern** (from RESEARCH.md code examples, aligned with execution_svc.go line 118):
```go
// Use context.Background() for Redis operations in services (not request context)
ctx := context.Background()
count, err := s.redis.ZCount(ctx, "users:online", fmt.Sprintf("%d", tenMinAgo), fmt.Sprintf("%d", now)).Result()
s.redis.Set(ctx, cacheKey, count, 30*time.Second)
```

**GORM raw query for execution stats** (from execution_svc.go lines 304-311, adapted):
```go
var total int64
s.db.Model(&models.Execution{}).
    Where("DATE(created_at) = ? AND status != 'pending'", today).
    Count(&total)
```

**ExecutionStatus constants** (from models/execution.go lines 16-21):
```go
const (
    ExecutionStatusPending   ExecutionStatus = "pending"
    ExecutionStatusRunning   ExecutionStatus = "running"
    ExecutionStatusSuccess   ExecutionStatus = "success"
    ExecutionStatusFailed    ExecutionStatus = "failed"
    ExecutionStatusPartial   ExecutionStatus = "partial"
    ExecutionStatusCancelled ExecutionStatus = "cancelled"
)
```

---

### `controllers/dashboard_controller.go` (controller, request-response)

**Analog:** `controllers/monitoring_controller.go` (simple service-backed controller)

**Controller structure** (from monitoring_controller.go lines 1-24, 26-43):
```go
package controllers

import (
    "net/http"

    "som-platform/pkg/errors"
    "som-platform/pkg/monitoring"
    "som-platform/pkg/response"
    "som-platform/services"

    "github.com/gin-gonic/gin"
)

type MonitoringController struct {
    prometheusClients map[string]*monitoring.PrometheusClient
    svc               *services.PrometheusConfigService
}

func NewMonitoringController(svc *services.PrometheusConfigService) *MonitoringController {
    return &MonitoringController{
        prometheusClients: make(map[string]*monitoring.PrometheusClient),
        svc:               svc,
    }
}
```

**Handler with error handling** (from monitoring_controller.go lines 26-43):
```go
func (c *MonitoringController) GetMetricsSummary(ctx *gin.Context) {
    requestID, _ := ctx.Get("request_id")
    requestIDStr, _ := requestID.(string)
    // ... validation ...

    client := c.getClient(env)
    summary, err := client.GetMetricSummary(ctx.Request.Context(), instance)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROMETHEUS_QUERY", "Failed to query Prometheus", errors.LayerHandler, requestIDStr))
        return
    }
    response.Success(ctx, summary)
}
```

---

### `routes/dashboard_routes.go` (route, request-response)

**Analog:** `routes/monitoring.go` (lines 1-28)

**Route registration pattern** (from monitoring.go lines 12-28):
```go
func RegisterMonitoringRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, db *gorm.DB) {
    var ctrl *controllers.MonitoringController
    if db != nil {
        svc := services.NewPrometheusConfigService(db)
        ctrl = controllers.NewMonitoringController(svc)
    } else {
        ctrl = controllers.NewMonitoringController(nil)
    }

    monitoring := rg.Group("/monitoring")
    monitoring.Use(jwtMW.MiddlewareFunc())
    {
        monitoring.GET("/metrics/summary", ctrl.GetMetricsSummary)
        monitoring.GET("/query", ctrl.QueryPrometheus)
        monitoring.GET("/instances", ctrl.GetInstances)
    }
}
```

**Key pattern:** Create service and controller inside function (dependency injection style), handle nil db gracefully, use `jwtMW.MiddlewareFunc()` for auth.

---

### `frontend/src/api/dashboard.ts` (API client, request-response)

**Analog:** `frontend/src/api/operations.ts` (lines 1-239)

**API client structure** (from operations.ts lines 1-2, 105-143):
```typescript
import apiClient from './client';

// ============ Credential API ============
export const credentialApi = {
  list: async (page = 1, pageSize = 20): Promise<PaginatedResponse<Credential>> => {
    const response = await apiClient.get('/credentials', {
      params: { page, pageSize },
    });
    return response.data.data;
  },
  // ...
};
```

**Response format** (from client.ts line 159 and operations.ts lines 112-113):
- `apiClient.get()` returns `response.data.data` (nested under `data` field per `{code, message, data}` format)
- TanStack Query `queryFn` returns the unwrapped data directly

---

### `routes/router.go` (MODIFY - add middleware + dashboard routes)

**Analog:** `routes/router.go` itself (lines 1-192, modification pattern from lines 116-117, 156-177)

**Adding middleware to chain** (from router.go lines 34-36):
```go
if db != nil {
    r.Use(middleware.AuditLog(db))
}
```

**Conditional Redis initialization** (from router.go lines 156-177):
```go
if cfg.Redis.Host != "" {
    rdb := redis.NewClient(&redis.Options{
        Addr:     cfg.Redis.Host + ":" + strconv.Itoa(cfg.Redis.Port),
        Password: cfg.Redis.Password,
        DB:       cfg.Redis.DB,
    })
    // Use rdb...
}
```

**Adding route registration** (from router.go lines 116-117):
```go
RegisterMonitoringRoutes(v1, jwtMiddleware, db)
RegisterDashboardRoutes(v1, jwtMiddleware, db, rdb)  // NEW: pass rdb for OnlineTracker
```

**OnlineTracker middleware placement** (after AuditLog, after Auth):
```go
// In Setup() after middleware initialization:
if rdb != nil {
    r.Use(middleware.OnlineTracker(rdb))
}
```

---

### `frontend/src/pages/DashboardPage.tsx` (MODIFY - replace value={0} with real data)

**Analog:** `frontend/src/pages/DashboardPage.tsx` itself (current hardcoded structure lines 1-31)

**Current structure** (from existing file):
```tsx
import { Card, Col, Row, Statistic, Typography } from 'antd';
import { UserOutlined, SafetyOutlined, FileTextOutlined, CloudServerOutlined } from '@ant-design/icons';

const { Title } = Typography;

export default function DashboardPage() {
  return (
    <div>
      <Title level={4} className="mb-6">欢迎使用 SOM-Platform</Title>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="在线用户" value={0} prefix={<UserOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="活跃角色" value={0} prefix={<SafetyOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="审计日志" value={0} prefix={<FileTextOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card><Statistic title="监控节点" value={0} prefix={<CloudServerOutlined />} /></Card>
        </Col>
      </Row>
    </div>
  );
}
```

**Pattern for TanStack Query integration** (from RESEARCH.md lines 353-358):
```tsx
const { data: onlineUsers, isLoading } = useQuery({
  queryKey: ['dashboard', 'online-users'],
  queryFn: dashboardApi.getOnlineUsers,
  refetchInterval: 60000,
  staleTime: 30000,
});
```

---

## Shared Patterns

### Authentication/Authorization
**Source:** `routes/monitoring.go` line 22
**Apply to:** All dashboard routes
```go
monitoring.Use(jwtMW.MiddlewareFunc())
```

### Response Format
**Source:** `pkg/response/response.go` lines 72-81
**Apply to:** All controller handlers
```go
func Success(c *gin.Context, data interface{}) {
    c.JSON(http.StatusOK, gin.H{
        "code":       0,
        "message":    "success",
        "data":       data,
        "requestId":  "",
    })
}
```

### Redis go-redis/v9 import
**Source:** `services/pubsub_service.go` line 8
**Apply to:** All services using Redis
```go
import "github.com/redis/go-redis/v9"
```

### Error handling pattern
**Source:** `controllers/monitoring_controller.go` lines 37-40
**Apply to:** All controller handlers
```go
if err != nil {
    response.Error(ctx, http.StatusInternalServerError, errors.New("ERR_PROMETHEUS_QUERY", "Failed to query Prometheus", errors.LayerHandler, requestIDStr))
    return
}
```

### Context usage for Redis
**Source:** `services/execution_svc.go` line 118
**Apply to:** All Redis operations in services
```go
// Use context.Background(), NOT c.Request.Context()
ctx := context.Background()
s.redis.ZCount(ctx, key, min, max)
```

### Frontend API client default export
**Source:** `frontend/src/api/client.ts` line 161
**Apply to:** All frontend API modules
```typescript
export default api;
```

---

## No Analog Found

None — all files have close matches in the codebase.

---

## Metadata

**Analog search scope:** middleware/, services/, controllers/, routes/, frontend/src/pages/, frontend/src/api/
**Files scanned:** 60+
**Pattern extraction date:** 2026-05-11
