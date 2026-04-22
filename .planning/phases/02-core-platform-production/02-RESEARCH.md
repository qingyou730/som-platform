# Phase 2 Research: Core Platform & Production

**Phase:** 02-core-platform-production
**Status:** Research completed
**Date:** 2026-04-21

---

## 1. Prometheus Integration

### 1.1 Prometheus API Query from Go

Prometheus提供REST API，Go后端有两种集成方式：

**方式A: 直接使用Prometheus HTTP API (推荐)**
```go
// pkg/monitoring/prometheus.go
package monitoring

import (
    "encoding/json"
    "fmt"
    "net/http"
    "time"

    "github.com/ali/viper"
)

type PrometheusClient struct {
    baseURL string
    client  *http.Client
}

type QueryResult struct {
    Status string `json:"status"`
    Data   struct {
        ResultType string `json:"resultType"`
        Result     []struct {
            Metric map[string]string `json:"metric"`
            Value  []interface{}     `json:"value"`
        } `json:"result"`
    } `json:"data"`
}

// NewPrometheusClient creates a client with multi-env support
func NewPrometheusClient(env string) *PrometheusClient {
    baseURL := viper.GetString(fmt.Sprintf("prometheus.%s.url", env))
    return &PrometheusClient{
        baseURL: baseURL,
        client: &http.Client{
            Timeout: 10 * time.Second,
        },
    }
}

// QueryRange executes a range query
func (c *PrometheusClient) QueryRange(query, start, end, step string) (*QueryResult, error) {
    url := fmt.Sprintf("%s/api/v1/query_range?query=%s&start=%s&end=%s&step=%s",
        c.baseURL, query, start, end, step)

    resp, err := c.client.Get(url)
    if err != nil {
        return nil, err
    }
    defer resp.Body.Close()

    var result QueryResult
    if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
        return nil, err
    }
    return &result, nil
}

// QueryInstant executes an instant query
func (c *PrometheusClient) QueryInstant(query, time string) (*QueryResult, error) {
    url := fmt.Sprintf("%s/api/v1/query?query=%s", c.baseURL, query)
    if time != "" {
        url += "&time=" + time
    }

    resp, err := c.client.Get(url)
    if err != nil {
        return nil, err
    }
    defer resp.Body.Close()

    var result QueryResult
    if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
        return nil, err
    }
    return &result, nil
}
```

**关键指标查询示例 (MON-01):**
```go
// CPU使用率
100 - (rate(node_cpu_seconds_total{mode="idle"}[5m]) * 100)

// 内存使用率
(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100

// 磁盘使用率
(node_filesystem_size_bytes{mountpoint="/"} - node_filesystem_avail_bytes{mountpoint="/"}) / node_filesystem_size_bytes{mountpoint="/"} * 100

// 网络流量
rate(node_network_receive_bytes_total[5m])
rate(node_network_transmit_bytes_total[5m])
```

**方式B: 使用prometheus/client_golang (适合暴露平台自身指标)**
```go
import "github.com/prometheus/client_golang/prometheus"
import "github.com/prometheus/client_golang/prometheus/promhttp"

var httpRequestsTotal = prometheus.NewCounterVec(
    prometheus.CounterOpts{
        Name: "http_requests_total",
        Help: "Total number of HTTP requests",
    },
    []string{"method", "endpoint"},
)

func init() {
    prometheus.MustRegister(httpRequestsTotal)
}

// 在 Gin 中使用
router.GET("/metrics", gin.WrapH(promhttp.Handler()))
```

### 1.2 Prometheus Proxy API (复用鉴权)

**设计决策 D-02: 后端代理转发Prometheus API请求，复用现有鉴权机制**

```go
// routes/monitoring.go
func SetupMonitoringRoutes(rg *gin.RouterGroup) {
    monitoring := rg.Group("/monitoring")
    monitoring.Use(middleware.JWTAuth()) // 复用JWT鉴权

    monitoring.GET("/query", handlePromQuery)
    monitoring.GET("/query_range", handlePromQueryRange)
    monitoring.GET("/targets", handlePromTargets)
}

// 后端代理转发示例
func handlePromQuery(c *gin.Context) {
    query := c.Query("query")
    env := c.Query("env") // dev/staging/prod

    client := monitoring.NewPrometheusClient(env)
    result, err := client.QueryInstant(query, "")
    if err != nil {
        response.Fail(c, "Failed to query Prometheus", err)
        return
    }
    response.Success(c, result)
}
```

**前端多环境配置 (D-01):**
```go
// config.yaml
prometheus:
  dev:
    url: "http://prometheus-dev:9090"
  staging:
    url: "http://prometheus-staging:9090"
  prod:
    url: "http://prometheus-prod:9090"
```

---

## 2. SSE (Server-Sent Events) Implementation

### 2.1 Gin SSE Endpoint Pattern

SSE适用于告警实时推送 (MON-05)，单向数据流比WebSocket更简单。

**SSE服务端实现:**
```go
// services/sse_service.go
package services

import (
    "encoding/json"
    "fmt"
    "sync"
    "time"

    "github.com/gin-gonic/gin"
)

type SSEClient struct {
    ID     string
    UserID uint
    Chan   chan []byte
}

type SSEService struct {
    clients    map[string]*SSEClient
    register   chan *SSEClient
    unregister chan *SSEClient
    broadcast  chan []byte
    mu         sync.RWMutex
}

var sseService *SSEService

func InitSSEService() *SSEService {
    sseService = &SSEService{
        clients:    make(map[string]*SSEClient),
        register:   make(chan *SSEClient),
        unregister: make(chan *SSEClient),
        broadcast:  make(chan []byte, 100),
    }
    go sseService.run()
    return sseService
}

func (s *SSEService) run() {
    for {
        select {
        case client := <-s.register:
            s.mu.Lock()
            s.clients[client.ID] = client
            s.mu.Unlock()

        case client := <-s.unregister:
            s.mu.Lock()
            if _, ok := s.clients[client.ID]; ok {
                delete(s.clients, client.ID)
                close(client.Chan)
            }
            s.mu.Unlock()

        case message := <-s.broadcast:
            s.mu.RLock()
            for _, client := range s.clients {
                select {
                case client.Chan <- message:
                default:
                    close(client.Chan)
                    delete(s.clients, client.ID)
                }
            }
            s.mu.RUnlock()
        }
    }
}

// SendAlert sends an alert to all connected clients
func (s *SSEService) SendAlert(alert interface{}) {
    data, _ := json.Marshal(alert)
    message := fmt.Sprintf("event: alert\ndata: %s\n\n", data)
    s.broadcast <- []byte(message)
}

// BroadcastMetricUpdate sends metric update to all clients
func (s *SSEService) BroadcastMetricUpdate(metrics interface{}) {
    data, _ := json.Marshal(metrics)
    message := fmt.Sprintf("event: metrics\ndata: %s\n\n", data)
    s.broadcast <- []byte(message)
}

func (s *SSEService) RegisterClient(client *SSEClient) {
    s.register <- client
}

func (s *SSEService) UnregisterClient(clientID string) {
    s.unregister <- clientID
}
```

**SSE HTTP Handler:**
```go
// handlers/sse_handler.go
package handlers

import (
    "github.com/gin-gonic/gin"
    "github.com/google/uuid"

    "som-platform/services"
)

func HandleSSE(c *gin.Context) {
    // 获取当前用户ID
    userID, _ := c.Get("userId")

    client := &services.SSEClient{
        ID:     uuid.New().String(),
        UserID: userID.(uint),
        Chan:   make(chan []byte, 100),
    }

    services.InitSSEService().RegisterClient(client)

    // 设置SSE响应头
    c.Header("Content-Type", "text/event-stream")
    c.Header("Cache-Control", "no-cache")
    c.Header("Connection", "keep-alive")
    c.Header("Access-Control-Allow-Origin", "*")

    // 心跳保活
    ticker := time.NewTicker(30 * time.Second)
    defer ticker.Stop()

    c.Stream(func(w gin.ResponseWriter) bool {
        select {
        case msg := <-client.Chan:
            w.Write(msg)
            return true

        case <-ticker.C:
            w.Write([]byte("event: ping\ndata: {}\n\n"))
            return true

        case <-c.Request.Context().Done():
            services.InitSSEService().UnregisterClient(client.ID)
            return false
        }
    })
}
```

### 2.2 前端React SSE Hook

```typescript
// frontend/src/hooks/useSSE.ts
import { useEffect, useRef, useCallback } from 'react';
import { useAuthStore } from '@/stores/authStore';

interface SSEMessage {
  event: string;
  data: unknown;
}

export function useSSE(endpoint: string, onMessage: (msg: SSEMessage) => void) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number>();
  const { token } = useAuthStore();

  const connect = useCallback(() => {
    if (!token) return;

    const url = `${import.meta.env.VITE_API_URL}${endpoint}?token=${token}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.addEventListener('alert', (e) => {
      onMessage({ event: 'alert', data: JSON.parse(e.data) });
    });

    eventSource.addEventListener('metrics', (e) => {
      onMessage({ event: 'metrics', data: JSON.parse(e.data) });
    });

    eventSource.addEventListener('ping', () => {
      // 心跳响应
    });

    eventSource.onerror = () => {
      eventSource.close();
      // 自动重连
      reconnectTimeoutRef.current = window.setTimeout(connect, 3000);
    };
  }, [endpoint, onMessage, token]);

  useEffect(() => {
    connect();
    return () => {
      eventSourceRef.current?.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connect]);

  return {
    reconnect: connect,
  };
}
```

---

## 3. Grafana Integration

### 3.1 跳转模式 (D-03)

```go
// 生成Grafana跳转链接
type GrafanaService struct {
    baseURL string
}

func (g *GrafanaService) GetDashboardURL(dashboardUID string, params map[string]string) string {
    u, _ := url.Parse(g.baseURL + "/d/" + dashboardUID)
    q := u.Query()
    for k, v := range params {
        q.Set(k, v)
    }
    u.RawQuery = q.Encode()
    return u.String()
}

// 使用示例
func handleGrafanaRedirect(c *gin.Context) {
    grafanaService := NewGrafanaService(viper.GetString("grafana.url"))
    redirectURL := grafanaService.GetDashboardURL("node-exporter", map[string]string{
        "from": "now-1h",
        "to":   "now",
    })
    c.Redirect(302, redirectURL)
}
```

### 3.2 iframe嵌入模式

**后端: 生成Signed URL (安全性)**
```go
import "github.com/grafana/grafana-api-golang-client"

func (g *GrafanaService) GetEmbedURL(dashboardUID string) (string, error) {
    // Grafana支持无token访问，但需配置allow_embedding=true
    // 建议配合Grafana内建的Signed URL增强安全性
    return fmt.Sprintf("%s/d-solo/%s?orgId=1&from=now-1h&to=now&panelId=1", 
        g.baseURL, dashboardUID), nil
}
```

**前端组件:**
```tsx
// frontend/src/components/Monitoring/GrafanaPanel.tsx
interface GrafanaPanelProps {
  url: string;
  title?: string;
}

export function GrafanaPanel({ url, title }: GrafanaPanelProps) {
  return (
    <div className="bg-white rounded-lg shadow p-4">
      {title && <h3 className="text-lg font-medium mb-4">{title}</h3>}
      <iframe
        src={url}
        className="w-full h-96 border-0 rounded"
        title={title}
        allow="fullscreen"
      />
    </div>
  );
}
```

**Grafana配置要求:**
```yaml
# grafana.ini
[security]
allow_embedding = true

[auth.anonymous]
enabled = true
```

---

## 4. Alertmanager Webhook Integration

### 4.1 Alertmanager Webhook Payload

Alertmanager发送的webhook格式:
```json
{
  "version": "4",
  "groupKey": "{}:{alertname=\"HighCPU\"}",
  "status": "firing",  // or "resolved"
  "receiver": "som-platform",
  "alerts": [
    {
      "status": "firing",
      "labels": {
        "alertname": "HighCPU",
        "severity": "critical",
        "instance": "server-01"
      },
      "annotations": {
        "summary": "High CPU usage detected",
        "description": "CPU usage is above 90%"
      },
      "startsAt": "2026-04-21T10:00:00Z",
      "endsAt": "0001-01-01T00:00:00Z"
    }
  ]
}
```

### 4.2 Alertmanager Receiver Service

```go
// services/alert_service.go
package services

import (
    "encoding/json"
    "time"

    "som-platform/models"
    "gorm.io/gorm"
)

type AlertmanagerWebhook struct {
    Version   string `json:"version"`
    GroupKey  string `json:"groupKey"`
    Status    string `json:"status"` // firing or resolved
    Receiver  string `json:"receiver"`
    Alerts    []Alert `json:"alerts"`
}

type Alert struct {
    Status      string            `json:"status"`
    Labels      map[string]string `json:"labels"`
    Annotations map[string]string `json:"annotations"`
    StartsAt    time.Time         `json:"startsAt"`
    EndsAt      time.Time         `json:"endsAt"`
}

type AlertService struct {
    db *gorm.DB
}

func NewAlertService(db *gorm.DB) *AlertService {
    return &AlertService{db: db}
}

// ProcessWebhook handles Alertmanager webhooks
func (s *AlertService) ProcessWebhook(webhook *AlertmanagerWebhook) error {
    for _, alert := range webhook.Alerts {
        existingAlert := models.Alert{}
        query := s.db.Where("fingerprint = ?", s.generateFingerprint(alert.Labels))

        if alert.Status == "resolved" {
            // Update to resolved
            query.Where("status IN ?", []string{"firing", "acknowledged"})
            if err := query.Updates(map[string]interface{}{
                "status":         "resolved",
                "resolved_at":    time.Now(),
            }).Error; err != nil {
                return err
            }
        } else {
            // firing - create or update
            if err := query.First(&existingAlert).Error; err == gorm.ErrRecordNotFound {
                // Create new alert
                newAlert := models.Alert{
                    Name:        alert.Labels["alertname"],
                    Status:      "firing",
                    Severity:    alert.Labels["severity"],
                    Labels:      alert.Labels,
                    Annotations: alert.Annotations,
                    StartsAt:    alert.StartsAt,
                    Fingerprint: s.generateFingerprint(alert.Labels),
                }
                if err := s.db.Create(&newAlert).Error; err != nil {
                    return err
                }
                // Broadcast to SSE clients
                InitSSEService().SendAlert(newAlert)
            } else if err == nil && existingAlert.Status == "firing" {
                // Already exists and firing, skip
                continue
            } else if existingAlert.Status == "acknowledged" {
                // Re-fired after acknowledgment
                if err := s.db.Model(&existingAlert).Updates(map[string]interface{}{
                    "status":     "firing",
                    "starts_at":  alert.StartsAt,
                }).Error; err != nil {
                    return err
                }
                InitSSEService().SendAlert(existingAlert)
            }
        }
    }
    return nil
}

func (s *AlertService) generateFingerprint(labels map[string]string) string {
    // Generate fingerprint from labels
    // Use the Alertmanager fingerprinting algorithm
    return labels["alertname"] + "-" + labels["instance"]
}

// UpdateAlertStatus updates alert acknowledgment/status
func (s *AlertService) UpdateAlertStatus(alertID uint, status, comment string, userID uint) error {
    updates := map[string]interface{}{
        "status": status,
    }
    if status == "acknowledged" {
        updates["acknowledged_by"] = userID
        updates["acknowledged_at"] = time.Now()
    } else if status == "resolved" {
        updates["resolved_at"] = time.Now()
    }

    return s.db.Model(&models.Alert{}).Where("id = ?", alertID).Updates(updates).Error
}
```

### 4.3 Alert State Machine (D-05)

```
      ┌─────────────┐
      │   FIRING    │
      └──────┬──────┘
             │
    acknowledge()
             │
             ▼
      ┌─────────────┐
      │ACKNOWLEDGED │──────┏────────────────────┐
      └──────┬──────┘      │                    │
             │              │ resolve()         │ re-fire
             │ resolve()     │                   │
             ▼              ▼                   │
      ┌─────────────┐ ┌─────────────┐           │
      │  RESOLVED   │ │   FIRING    │◄──────────┘
      └─────────────┘ └─────────────┘
```

### 4.4 Alert Webhook Receiver Endpoint

```go
// routes/alertmanager.go
func SetupAlertRoutes(rg *gin.RouterGroup) {
    alerts := rg.Group("/alerts")

    // Alertmanager webhook (no JWT, uses shared secret)
    alerts.POST("/webhook", middleware.AlertmanagerAuth(), alertHandler.ReceiveWebhook)

    // Alert CRUD (JWT protected)
    alerts.Use(middleware.JWTAuth())
    alerts.GET("", alertHandler.ListAlerts)
    alerts.GET("/:id", alertHandler.GetAlert)
    alerts.PUT("/:id/status", alertHandler.UpdateStatus)
}

// Alertmanager认证中间件
func AlertmanagerAuth() gin.HandlerFunc {
    return func(c *gin.Context) {
        secret := viper.GetString("alertmanager.webhook_secret")
        token := c.GetHeader("Authorization")

        if token != "Bearer "+secret {
            c.JSON(401, gin.H{"error": "unauthorized"})
            c.Abort()
            return
        }
        c.Next()
    }
}
```

---

## 5. Asset Data Model (D-06, D-07)

### 5.1 Database Schema

**Migration: 002_assets.up.sql**
```sql
CREATE TABLE asset_tags (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    color VARCHAR(20) DEFAULT '#1890ff',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_name (name)
);

CREATE TABLE servers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    hostname VARCHAR(255) NOT NULL,
    ip VARCHAR(45) NOT NULL,
    status ENUM('online', 'offline', 'maintenance') DEFAULT 'offline',
    idc VARCHAR(100),
    cpu_cores INT,
    memory_gb INT,
    disk_gb INT,
    os VARCHAR(100),
    tags JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    INDEX idx_status (status),
    INDEX idx_ip (ip)
);

CREATE TABLE services (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type ENUM('web', 'database', 'cache', 'queue', 'storage', 'other') NOT NULL,
    port INT,
    status ENUM('running', 'stopped', 'warning', 'unknown') DEFAULT 'unknown',
    version VARCHAR(50),
    server_id BIGINT UNSIGNED,
    tags JSON,
    metadata JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE SET NULL,
    INDEX idx_type (type),
    INDEX idx_status (status)
);

CREATE TABLE server_tag_relations (
    server_id BIGINT UNSIGNED,
    tag_id BIGINT UNSIGNED,
    PRIMARY KEY (server_id, tag_id),
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES asset_tags(id) ON DELETE CASCADE
);

CREATE TABLE service_tag_relations (
    service_id BIGINT UNSIGNED,
    tag_id BIGINT UNSIGNED,
    PRIMARY KEY (service_id, tag_id),
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES asset_tags(id) ON DELETE CASCADE
);
```

### 5.2 GORM Models

```go
// models/asset.go
package models

import (
    "encoding/json"
    "time"

    "gorm.io/gorm"
)

type AssetTag struct {
    ID        uint      `gorm:"primaryKey" json:"id"`
    Name      string    `gorm:"type:varchar(100);uniqueIndex" json:"name"`
    Color     string    `gorm:"type:varchar(20);default:'#1890ff'" json:"color"`
    CreatedAt time.Time `json:"createdAt"`
}

type Server struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Hostname  string         `gorm:"type:varchar(255);not null" json:"hostname"`
    IP        string         `gorm:"type:varchar(45);not null;index" json:"ip"`
    Status    string         `gorm:"type:enum('online','offline','maintenance');default:'offline'" json:"status"`
    IDC       string         `gorm:"type:varchar(100)" json:"idc"`
    CPUCores  int            `json:"cpuCores"`
    MemoryGB  int            `json:"memoryGb"`
    DiskGB    int            `json:"diskGb"`
    OS        string         `gorm:"type:varchar(100)" json:"os"`
    Tags      StringArray    `gorm:"type:json" json:"tags"`
    Services  []Service      `gorm:"foreignKey:ServerID" json:"services,omitempty"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

type Service struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Name      string         `gorm:"type:varchar(255);not null" json:"name"`
    Type      string         `gorm:"type:enum('web','database','cache','queue','storage','other');not null" json:"type"`
    Port      int            `json:"port"`
    Status    string         `gorm:"type:enum('running','stopped','warning','unknown');default:'unknown'" json:"status"`
    Version   string         `gorm:"type:varchar(50)" json:"version"`
    ServerID  *uint          `gorm:"index" json:"serverId"`
    Server    *Server        `json:"server,omitempty"`
    Tags      StringArray    `gorm:"type:json" json:"tags"`
    Metadata  StringArray    `gorm:"type:json" json:"metadata"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// StringArray is a custom type for JSON array in MySQL
type StringArray []string

func (s *StringArray) Scan(value interface{}) error {
    if value == nil {
        *s = []string{}
        return nil
    }
    bytes, ok := value.([]byte)
    if !ok {
        return nil
    }
    return json.Unmarshal(bytes, s)
}

func (s StringArray) Value() (interface{}, error) {
    if s == nil {
        return "[]", nil
    }
    return json.Marshal(s)
}

// Alert Model (for alert persistence)
type Alert struct {
    ID               uint           `gorm:"primaryKey" json:"id"`
    Name             string         `gorm:"type:varchar(255);not null;index" json:"name"`
    Status           string         `gorm:"type:enum('firing','acknowledged','resolved');default:'firing'" json:"status"`
    Severity         string         `gorm:"type:varchar(20)" json:"severity"`
    Labels           StringArray    `gorm:"type:json" json:"labels"`
    Annotations      StringArray    `gorm:"type:json" json:"annotations"`
    StartsAt         time.Time      `json:"startsAt"`
    AcknowledgedBy   *uint         `json:"acknowledgedBy"`
    AcknowledgedAt   *time.Time    `json:"acknowledgedAt"`
    ResolvedAt       *time.Time    `json:"resolvedAt"`
    Fingerprint      string         `gorm:"type:varchar(255);index" json:"fingerprint"`
    CreatedAt        time.Time      `json:"createdAt"`
    UpdatedAt        time.Time      `json:"updatedAt"`
}
```

### 5.3 Asset Service

```go
// services/asset_service.go
package services

import (
    "errors"

    "som-platform/models"
    "gorm.io/gorm"
)

type AssetService struct {
    db *gorm.DB
}

func NewAssetService(db *gorm.DB) *AssetService {
    return &AssetService{db: db}
}

// Server CRUD
func (s *AssetService) CreateServer(server *models.Server) error {
    return s.db.Create(server).Error
}

func (s *AssetService) GetServer(id uint) (*models.Server, error) {
    var server models.Server
    if err := s.db.Preload("Services").First(&server, id).Error; err != nil {
        return nil, err
    }
    return &server, nil
}

func (s *AssetService) ListServers(filter map[string]interface{}) ([]models.Server, error) {
    var servers []models.Server
    query := s.db

    if status, ok := filter["status"]; ok {
        query = query.Where("status = ?", status)
    }
    if tag, ok := filter["tag"]; ok {
        query = query.Where("JSON_CONTAINS(tags, ?)", `"`+tag.(string)+`"`)
    }

    if err := query.Preload("Services").Find(&servers).Error; err != nil {
        return nil, err
    }
    return servers, nil
}

func (s *AssetService) UpdateServer(id uint, updates map[string]interface{}) error {
    return s.db.Model(&models.Server{}).Where("id = ?", id).Updates(updates).Error
}

func (s *AssetService) DeleteServer(id uint) error {
    return s.db.Delete(&models.Server{}, id).Error
}

// Tag CRUD
func (s *AssetService) CreateTag(tag *models.AssetTag) error {
    return s.db.Create(tag).Error
}

func (s *AssetService) ListTags() ([]models.AssetTag, error) {
    var tags []models.AssetTag
    if err := s.db.Find(&tags).Error; err != nil {
        return nil, err
    }
    return tags, nil
}

func (s *AssetService) DeleteTag(id uint) error {
    return s.db.Delete(&models.AssetTag{}, id).Error
}
```

---

## 6. Helm Chart Structure (D-08)

### 6.1 Helm Chart目录结构

```
helm/som-platform/
├── Chart.yaml
├── values.yaml
├── templates/
│   ├── NOTES.txt
│   ├── _helpers.tpl
│   ├── deployment.yaml
│   ├── service.yaml
│   ├── ingress.yaml
│   ├── configmap.yaml
│   ├── secret.yaml
│   └── hpa.yaml
└── .helmignore
```

### 6.2 Chart.yaml

```yaml
# helm/som-platform/Chart.yaml
apiVersion: v2
name: som-platform
description: Smart Operations Management Platform
type: application
version: 0.1.0
appVersion: "1.0.0"
keywords:
  - som
  - ops
  - platform
maintainers:
  - name: DevOps Team
    email: devops@example.com
```

### 6.3 values.yaml

```yaml
# helm/som-platform/values.yaml

replicaCount: 2

image:
  repository: som-platform/backend
  tag: "latest"
  pullPolicy: IfNotPresent

imagePullSecrets: []
nameOverride: ""
fullnameOverride: ""

service:
  type: ClusterIP
  port: 8080

ingress:
  enabled: true
  className: "nginx"
  annotations:
    cert-manager.io/cluster-issuer: "letsencrypt-prod"
    nginx.ingress.kubernetes.io/proxy-body-size: "10m"
  hosts:
    - host: som-platform.example.com
      paths:
        - path: /
          pathType: Prefix
  tls:
    - secretName: som-platform-tls
      hosts:
        - som-platform.example.com

resources:
  limits:
    cpu: 500m
    memory: 512Mi
  requests:
    cpu: 100m
    memory: 128Mi

autoscaling:
  enabled: true
  minReplicas: 2
  maxReplicas: 10
  targetCPUUtilizationPercentage: 70

# 后端配置
config:
  # 数据库配置通过secret传递
  db:
    host: "som-mysql"
    port: 3306
    database: "som_platform"

  # Redis配置（可选）
  redis:
    host: "som-redis"
    port: 6379

  # Prometheus配置（可选）
  prometheus:
    dev:
      url: "http://prometheus-dev:9090"
    staging:
      url: "http://prometheus-staging:9090"
    prod:
      url: "http://prometheus-prod:9090"

  # Grafana配置
  grafana:
    url: "https://grafana.example.com"

  # Alertmanager配置
  alertmanager:
    webhookSecret: "your-secret-here"
    url: "http://alertmanager:9093"

# 前端配置
frontend:
  image:
    repository: som-platform/frontend
    tag: "latest"

  replicaCount: 2

  service:
    type: ClusterIP
    port: 80

  resources:
    limits:
      cpu: 300m
      memory: 256Mi
    requests:
      cpu: 50m
      memory: 64Mi

# 依赖服务配置
mysql:
  enabled: false  # 使用外部MySQL时设为false
  auth:
    database: som_platform

redis:
  enabled: false  # 使用外部Redis时设为false

# 探针配置
livenessProbe:
  httpGet:
    path: /health/live
    port: 8080
  initialDelaySeconds: 30
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /health/ready
    port: 8080
  initialDelaySeconds: 5
  periodSeconds: 5
```

### 6.4 Deployment Template

```yaml
# helm/som-platform/templates/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ include "som-platform.fullname" . }}-backend
  labels:
    {{- include "som-platform.labels" . | nindent 4 }}
    component: backend
spec:
  replicas: {{ .Values.replicaCount }}
  selector:
    matchLabels:
      {{- include "som-platform.selectorLabels" . | nindent 6 }}
      component: backend
  template:
    metadata:
      labels:
        {{- include "som-platform.selectorLabels" . | nindent 8 }}
        component: backend
    spec:
      {{- with .Values.imagePullSecrets }}
      imagePullSecrets:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      containers:
        - name: backend
          image: "{{ .Values.image.repository }}:{{ .Values.image.tag }}"
          imagePullPolicy: {{ .Values.image.pullPolicy }}
          ports:
            - name: http
              containerPort: 8080
              protocol: TCP
          env:
            - name: CONFIG_PATH
              value: /etc/som-platform
          {{- if .Values.config.db.host }}
            - name: DB_HOST
              value: {{ .Values.config.db.host }}
            - name: DB_PORT
              value: {{ .Values.config.db.port | quote }}
            - name: DB_DATABASE
              value: {{ .Values.config.db.database }}
            - name: DB_USER
              valueFrom:
                secretKeyRef:
                  name: {{ include "som-platform.fullname" . }}-db-secret
                  key: username
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: {{ include "som-platform.fullname" . }}-db-secret
                  key: password
          {{- end }}
          livenessProbe:
            {{- toYaml .Values.livenessProbe | nindent 12 }}
          readinessProbe:
            {{- toYaml .Values.readinessProbe | nindent 12 }}
          resources:
            {{- toYaml .Values.resources | nindent 12 }}
          volumeMounts:
            - name: config
              mountPath: /etc/som-platform
              readOnly: true
      volumes:
        - name: config
          configMap:
            name: {{ include "som-platform.fullname" . }}-config
```

### 6.5 ConfigMap Template

```yaml
# helm/som-platform/templates/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: {{ include "som-platform.fullname" . }}-config
  labels:
    {{- include "som-platform.labels" . | nindent 4 }}
data:
  config.yaml: |
    server:
      port: 8080
      mode: {{ .Values.config.mode | default "release" }}

    database:
      host: {{ .Values.config.db.host | default "localhost" }}
      port: {{ .Values.config.db.port | default 3306 }}
      name: {{ .Values.config.db.database | default "som_platform" }}
      max_open_conns: 25
      max_idle_conns: 5

    prometheus:
      {{- toYaml .Values.config.prometheus | nindent 6 }}

    grafana:
      url: {{ .Values.config.grafana.url }}

    alertmanager:
      webhook_secret: {{ .Values.config.alertmanager.webhookSecret }}
      url: {{ .Values.config.alertmanager.url }}

    jwt:
      secret: {{ .Values.config.jwt.secret }}
      expiry_hours: 24
```

### 6.6 需要的健康检查端点

```go
// 后端需要实现健康检查端点
func SetupHealthRoutes(r *gin.Engine) {
    r.GET("/health/live", func(c *gin.Context) {
        c.JSON(200, gin.H{"status": "ok"})
    })

    r.GET("/health/ready", func(c *gin.Context) {
        // 检查数据库连接
        db, _ := c.Get("db")
        if db.(*gorm.DB).DB().Ping() != nil {
            c.JSON(503, gin.H{"status": "db unavailable"})
            return
        }
        c.JSON(200, gin.H{"status": "ok"})
    })
}
```

---

## 7. 前端监控看板设计

### 7.1 React组件结构

```
frontend/src/pages/Monitoring/
├── index.tsx                 # 监控主页面
├── components/
│   ├── MetricCard.tsx        # 指标卡片
│   ├── MetricChart.tsx       # 指标图表
│   ├── AlertList.tsx        # 告警列表
│   ├── AlertDetail.tsx      # 告警详情
│   ├── ServerList.tsx       # 服务器列表
│   └── GrafanaPanel.tsx     # Grafana嵌入面板
├── hooks/
│   ├── useMetrics.ts        # 指标数据hook
│   └── useAlerts.ts         # 告警数据hook
└── services/
    └── monitoringApi.ts     # 监控API调用
```

### 7.2 MetricCard组件

```tsx
// frontend/src/pages/Monitoring/components/MetricCard.tsx
interface MetricCardProps {
  title: string;
  value: number | string;
  unit?: string;
  trend?: 'up' | 'down' | 'stable';
  status?: 'normal' | 'warning' | 'critical';
}

export function MetricCard({ title, value, unit, trend, status = 'normal' }: MetricCardProps) {
  const statusColors = {
    normal: 'bg-green-50 text-green-700',
    warning: 'bg-yellow-50 text-yellow-700',
    critical: 'bg-red-50 text-red-700',
  };

  const trendIcons = {
    up: '↑',
    down: '↓',
    stable: '→',
  };

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center justify-between">
        <span className="text-gray-500 text-sm">{title}</span>
        {trend && <span className="text-gray-400">{trendIcons[trend]}</span>}
      </div>
      <div className="mt-2 flex items-baseline">
        <span className={`text-2xl font-semibold ${statusColors[status].split(' ')[1]}`}>
          {value}
        </span>
        {unit && <span className="ml-1 text-gray-400">{unit}</span>}
      </div>
    </div>
  );
}
```

### 7.3 useMetrics Hook (TanStack Query + SSE)

```tsx
// frontend/src/pages/Monitoring/hooks/useMetrics.ts
import { useQuery } from '@tanstack/react-query';
import { useSSE } from '@/hooks/useSSE';
import { useState, useCallback } from 'react';
import { monitoringApi } from '../services/monitoringApi';

export function useMetrics(env: 'dev' | 'staging' | 'prod') {
  const [liveMetrics, setLiveMetrics] = useState<Record<string, number>>({});

  // 获取静态指标（CPU、内存等）
  const { data: summary } = useQuery({
    queryKey: ['metrics', 'summary', env],
    queryFn: () => monitoringApi.getMetricSummary(env),
    refetchInterval: 30000, // 30秒轮询
  });

  // SSE实时告警
  const handleSSEMessage = useCallback((msg: { event: string; data: unknown }) => {
    if (msg.event === 'metrics') {
      setLiveMetrics((prev) => ({ ...prev, ...(msg.data as Record<string, number>) }));
    }
  }, []);

  useSSE('/api/v1/sse/metrics', handleSSEMessage);

  return {
    summary,
    liveMetrics,
  };
}
```

### 7.4 AlertList组件

```tsx
// frontend/src/pages/Monitoring/components/AlertList.tsx
import { Table, Tag, Button, Space, Modal, message } from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { monitoringApi } from '../services/monitoringApi';
import type { Alert } from '@/types';

export function AlertList() {
  const queryClient = useQueryClient();

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: monitoringApi.getAlerts,
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      monitoringApi.updateAlertStatus(id, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      message.success('Status updated');
    },
  });

  const columns = [
    {
      title: 'Name',
      dataIndex: 'name',
      key: 'name',
    },
    {
      title: 'Severity',
      dataIndex: 'severity',
      key: 'severity',
      render: (severity: string) => {
        const colors = { critical: 'red', warning: 'orange', info: 'blue' };
        return <Tag color={colors[severity] || 'default'}>{severity}</Tag>;
      },
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => {
        const colors = { firing: 'red', acknowledged: 'orange', resolved: 'green' };
        return <Tag color={colors[status] || 'default'}>{status}</Tag>;
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_: unknown, record: Alert) => (
        <Space>
          {record.status === 'firing' && (
            <Button
              size="small"
              onClick={() => updateStatusMutation.mutate({ id: record.id, status: 'acknowledged' })}
            >
              Acknowledge
            </Button>
          )}
          <Button
            size="small"
            onClick={() => updateStatusMutation.mutate({ id: record.id, status: 'resolved' })}
          >
            Resolve
          </Button>
        </Space>
      ),
    },
  ];

  return <Table columns={columns} dataSource={alerts} loading={isLoading} rowKey="id" />;
}
```

---

## 8. 路由设计

### 8.1 后端路由

```go
// routes/routes.go
func SetupRoutes(r *gin.Engine) {
    // ... existing auth routes ...

    // Monitoring routes
    monitoring := v1.Group("/monitoring")
    monitoring.Use(middleware.JWTAuth())
    {
        monitoring.GET("/metrics", handleMetricsQuery)
        monitoring.GET("/metrics/summary", handleMetricsSummary)
        monitoring.GET("/targets", handlePromTargets)
        monitoring.GET("/grafana/url", handleGrafanaURL)
    }

    // Alert routes
    alerts := v1.Group("/alerts")
    {
        alerts.POST("/webhook", alertHandler.ReceiveWebhook) // No JWT for Alertmanager
        alerts.Use(middleware.JWTAuth())
        alerts.GET("", alertHandler.ListAlerts)
        alerts.GET("/:id", alertHandler.GetAlert)
        alerts.PUT("/:id/status", alertHandler.UpdateStatus)
    }

    // Asset routes
    assets := v1.Group("/assets")
    assets.Use(middleware.JWTAuth())
    {
        // Servers
        assets.GET("/servers", assetHandler.ListServers)
        assets.POST("/servers", assetHandler.CreateServer)
        assets.GET("/servers/:id", assetHandler.GetServer)
        assets.PUT("/servers/:id", assetHandler.UpdateServer)
        assets.DELETE("/servers/:id", assetHandler.DeleteServer)

        // Services
        assets.GET("/services", assetHandler.ListServices)
        assets.POST("/services", assetHandler.CreateService)
        assets.GET("/services/:id", assetHandler.GetService)
        assets.PUT("/services/:id", assetHandler.UpdateService)
        assets.DELETE("/services/:id", assetHandler.DeleteService)

        // Tags
        assets.GET("/tags", assetHandler.ListTags)
        assets.POST("/tags", assetHandler.CreateTag)
        assets.DELETE("/tags/:id", assetHandler.DeleteTag)
    }

    // SSE route
    v1.GET("/sse/metrics", sseHandler.HandleSSE)
}
```

---

## 9. 前端路由

```tsx
// frontend/src/router/index.tsx
import { createBrowserRouter } from 'react-router';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    children: [
      {
        path: 'dashboard',
        element: <Dashboard />,
      },
      {
        path: 'monitoring',
        children: [
          {
            index: true,
            element: <MonitoringDashboard />,
          },
          {
            path: 'alerts',
            element: <AlertListPage />,
          },
        ],
      },
      {
        path: 'assets',
        children: [
          {
            index: true,
            element: <AssetOverview />,
          },
          {
            path: 'servers',
            element: <ServerListPage />,
          },
          {
            path: 'services',
            element: <ServiceListPage />,
          },
        ],
      },
      // ... existing routes ...
    ],
  },
]);
```

---

## 10. 实现顺序建议

### Wave 1: 基础设施
1. 数据库迁移 (servers, services, tags, alerts表)
2. Prometheus客户端封装
3. Alertmanager webhook接收器
4. 告警状态管理

### Wave 2: 后端API
1. 监控查询API (代理Prometheus)
2. 告警CRUD API
3. 资产CRUD API
4. SSE服务

### Wave 3: 前端基础
1. 监控看板页面框架
2. 指标卡片和图表组件
3. 告警列表页面
4. SSE集成

### Wave 4: 前端高级
1. 资产管理页面
2. Grafana集成
3. 实时数据更新
4. 响应式布局优化

### Wave 5: K8s部署
1. Helm Chart创建
2. 健康检查端点实现
3. 配置管理优化
4. 部署验证

---

## 11. 关键技术点总结

| 技术点 | 推荐方案 | 理由 |
|--------|----------|------|
| Prometheus查询 | 直接调用HTTP API | 灵活，支持多环境配置 |
| 实时推送 | SSE | 单向推送简单，与HTTP兼容 |
| Grafana集成 | 跳转+iframe并行 | 灵活切换两种模式 |
| 告警状态 | MySQL持久化 | 跨用户共享，刷新不丢失 |
| 资产标签 | JSON数组存储 | 简单，满足v1需求 |
| K8s部署 | Helm Chart | 模板化能力强 |
| 健康检查 | /health/live + /health/ready | K8s探针必需 |

---

## 12. 潜在风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Prometheus API变更 | 监控数据获取失败 | 封装客户端，版本隔离 |
| SSE连接数过多 | 服务器资源消耗 | 连接数限制，断开清理 |
| Grafana iframe阻塞 | 页面加载慢 | 懒加载+错误边界 |
| Alertmanager重复告警 | 状态不一致 | 幂等处理+指纹去重 |
| 资产数据量大 | 查询慢 | 分页+索引优化 |

---

*Research completed: 2026-04-21*
