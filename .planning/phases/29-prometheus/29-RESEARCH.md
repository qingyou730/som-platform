# Phase 29: Prometheus Alert Rules - Research

**Researched:** 2026-05-11
**Domain:** Prometheus alerting rules management with K8s ConfigMap synchronization
**Confidence:** MEDIUM-HIGH

## Summary

Phase 29 implements Prometheus alert rule management. Users can view, create, edit, and delete Prometheus alerting rules. Key technical decisions include:
- **Storage**: AlertRule model in MySQL with JSON columns for labels/annotations
- **PromQL Validation**: Uses Prometheus `/api/v1/query` API with `limit=0` to validate syntax without fetching data
- **Sync Strategy**: Rules written to YAML files, stored in Kubernetes ConfigMap, Prometheus auto-reloads via `kubectl rollout restart`
- **Frontend**: Table + Detail Drawer pattern with separate Create/Edit pages

Primary recommendation: Follow existing GORM patterns from `models/alert.go` for the AlertRule model, reuse `ClusterRegistry` for K8s client access, and use `kubectl rollout restart` for Prometheus reload (most reliable K8s-native approach).

## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01**: AlertRule model includes description + annotations fields
- **D-02**: Labels/Annotations stored as JSON (TEXT/JSON column type)
- **D-03**: Only enabled boolean flag (no approval workflow)
- **D-04**: for field optional (allows NULL), supports multiple time format presets (1m/5m/10m/30m/1h)
- **D-05**: Frontend real-time + backend save dual validation
- **D-06**: Prometheus /api/v1/query API for validation (limit=0)
- **D-07**: Optional save when Prometheus unreachable (user chooses "still save")
- **D-08**: Write rules to Prometheus rule files (YAML format)
- **D-09**: ConfigMap mounted rule files, Prometheus auto-detects ConfigMap changes
- **D-10**: ConfigMap update triggers Prometheus reload (method TBD - research needed)
- **D-11**: AlertRule list uses Table + Detail Drawer
- **D-12**: Create/Edit uses new page routes (/alerts/new, /alerts/:id/edit)
- **D-13**: Status and severity shown as Tag labels with colors

### Claude's Discretion
- Prometheus reload trigger method (D-10): kubectl rollout restart vs SIGHUP vs Prometheus API reload
- Frontend PromQL validation UX (debounce timing, error display)
- AlertRule list filter implementation

### Deferred Ideas (OUT OF SCOPE)
- Approval workflow (approval_status + approved_by)
- Alert rule preview/test
- Prometheus reload trigger mechanism (D-10)

---

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ALERT-01 | 用户可以查看告警规则列表（名称、标签、告警条件、状态） | Table + Drawer pattern from K8s pages; Tag component for severity/status |
| ALERT-02 | 用户可以查看单条告警规则的详细信息 | Drawer component (400px width) showing full AlertRule details |
| ALERT-03 | 用户可以创建新的告警规则（名称、标签、PromQL 表达式、持续时间、严重程度） | New page route /alerts/new; Form with validation |
| ALERT-04 | 用户可以编辑已有的告警规则 | Route /alerts/:id/edit; same Form as create |
| ALERT-05 | 用户可以删除告警规则（带二次确认） | DeleteConfirmModal pattern from K8s pages |
| ALERT-06 | 创建/编辑告警规则时对 PromQL 表达式进行语法验证 | Prometheus /api/v1/query API with limit=0 |
| ALERT-07 | 告警规则存储使用 MySQL 数据库（AlertRule model） | GORM model with JSON columns (StringArray pattern) |
| ALERT-08 | 告警规则变更通过 Prometheus API 同步到 Prometheus server | K8s ConfigMap update via client-go; kubectl rollout restart |

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| AlertRule CRUD | API/Backend | — | Database operations, business logic |
| PromQL validation | API/Backend | Frontend | Backend validation endpoint; frontend debounced calls |
| ConfigMap sync | K8s Cluster | — | client-go writes ConfigMap |
| Prometheus reload | K8s Cluster | — | kubectl rollout restart runs in cluster |
| AlertRule list UI | Frontend | — | Table + Drawer pattern |
| Form UI | Frontend | — | Ant Design Form with validation |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| GORM v2 | latest | ORM for AlertRule model | Project standard, AutoMigrate used |
| client-go | latest | K8s API client for ConfigMap | Already used in ClusterRegistry |
| go-redis/v9 | latest | Optional Redis caching | Phase 28 established Redis patterns |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| YAML marshaling | gopkg.in/yaml.v3 | Serialize rules to Prometheus format | Writing ConfigMap data |
| resty/v2 | latest | HTTP client for Prometheus API | Querying Prometheus for validation |

**Installation:**
```bash
# No new dependencies required
# All libraries already in use by project
```

---

## Architecture Patterns

### System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Frontend (React)                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐   │
│  │ AlertRule   │  │ Create/Edit  │  │ PromQL Validation       │   │
│  │ List Page    │  │ Form Page    │  │ (debounced 500ms)       │   │
│  │ /alerts      │  │ /alerts/new  │  └───────────┬──────────────┘   │
│  └──────┬───────┘  │  /alerts/:id │              │                   │
│         │          └──────┬───────┘              │ /api/v1/query     │
│         │                 │                      │ (limit=0)          │
└─────────┼─────────────────┼──────────────────────┼───────────────────┘
          │                 │                      │
          ▼                 ▼                      ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        Backend (Go/Gin)                              │
│  ┌────────────────┐  ┌────────────────┐  ┌──────────────────────┐   │
│  │ AlertRule      │  │ AlertRule     │  │ PrometheusConfigSvc  │   │
│  │ Controller     │  │ Service       │  │ (reads Prometheus URL)│   │
│  │ /api/alerts/*  │  │ CRUD + Sync   │  └──────────┬───────────┘   │
│  └───────┬────────┘  └───────┬────────┘             │              │
│          │                    │                      │              │
│          ▼                    ▼                      ▼              │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                      MySQL Database                          │   │
│  │  AlertRule (id, name, expr, for, severity, labels,          │   │
│  │              annotations, enabled, cluster_id, ...)          │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              │ ClusterRegistry (existing pattern)
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Kubernetes Cluster                                │
│  ┌──────────────────────┐  ┌────────────────────────────────────┐   │
│  │ ConfigMap            │  │ Prometheus Pod                      │   │
│  │ (prometheus-rules)   │──│ - reads rule files from ConfigMap  │   │
│  │ - rule files (YAML)  │  │ - auto-reloads on ConfigMap change │   │
│  └──────────────────────┘  └────────────────────────────────────┘   │
│                              │                                       │
│                              │ kubectl rollout restart prometheus    │
└──────────────────────────────┼───────────────────────────────────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │ SOM-Platform Pod    │
                    │ (has kubeconfig to  │
                    │  manage ConfigMap)  │
                    └──────────────────────┘
```

### Recommended Project Structure

```
backend/
├── models/
│   └── alert_rule.go          # NEW: AlertRule model (JSON columns)
├── services/
│   ├── alert_rule_service.go  # NEW: AlertRule CRUD + sync logic
│   └── prometheus_config_svc.go  # (existing - reuse for Prometheus URL)
├── controllers/
│   └── alert_rule_controller.go  # NEW: HTTP handlers
├── routes/
│   └── alert_rules.go         # NEW: Route registration
└── pkg/
    └── kube/
        └── rule_exporter.go   # NEW: ConfigMap YAML generation

frontend/src/
├── pages/
│   ├── AlertRules/
│   │   ├── index.tsx          # List page (Table + Drawer)
│   │   ├── AlertRuleForm.tsx  # Create/Edit form
│   │   ├── AlertRuleDetail.tsx # Drawer content
│   │   └── AlertRuleList.tsx  # Table component
│   └── Monitoring/
│       └── alerts.tsx         # (existing -告警管理 page)
├── api/
│   └── alertRuleApi.ts        # NEW: API client
├── hooks/
│   └── useAlertRules.ts       # NEW: TanStack Query hooks
└── types/
    └── alertRule.ts           # NEW: TypeScript types
```

### Pattern 1: JSON Columns with StringArray

**Reference:** `models/alert.go` - StringArray type for JSON serialization

```go
// models/alert_rule.go
type AlertRule struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(255);not null" json:"name"`
    Expr        string         `gorm:"type:text;not null" json:"expr"`         // PromQL expression
    ForDuration *string        `gorm:"type:varchar(20)" json:"forDuration"`    // NULL = immediate
    Severity    string         `gorm:"type:varchar(20);not null" json:"severity"` // critical/warning/info
    Labels      StringArray    `gorm:"type:json" json:"labels"`                 // JSON object as array
    Annotations StringArray    `gorm:"type:json" json:"annotations"`           // JSON object as array
    Description string         `gorm:"type:text" json:"description"`
    Enabled     bool           `gorm:"default:true" json:"enabled"`
    ClusterID   uint           `gorm:"not null" json:"clusterId"`              // Which K8s cluster
    CreatedBy   uint           `gorm:"not null" json:"createdBy"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt  `gorm:"index" json:"-"`
}

func (AlertRule) TableName() string {
    return "alert_rules"
}
```

**Labels/Annotations JSON format (stored as StringArray):**
```json
// Labels: {"severity":"critical","team":"sre"}
// Annotations: {"description":"High CPU usage","runbook":"https://wiki.example.com/cpu"}
```

### Pattern 2: Prometheus Rule File YAML Format

**Prometheus native format:**
```yaml
groups:
  - name: som-platform-rules
    rules:
      - alert: HighCPUUsage
        expr: node_cpu_usage > 90
        for: 5m
        labels:
          severity: critical
          team: sre
        annotations:
          description: CPU usage is {{ $value }}%
          runbook: https://wiki.example.com/cpu
```

**Go struct for YAML generation:**
```go
type PrometheusRuleFile struct {
    Groups []RuleGroup `yaml:"groups"`
}

type RuleGroup struct {
    Name  string `yaml:"name"`
    Rules []Rule `yaml:"rules"`
}

type Rule struct {
    Alert       string            `yaml:"alert,omitempty"`
    Expr        string            `yaml:"expr"`
    For         string            `yaml:"for,omitempty"`
    Labels      map[string]string `yaml:"labels,omitempty"`
    Annotations map[string]string `yaml:"annotations,omitempty"`
}
```

### Pattern 3: ConfigMap Update with client-go

**Reference:** `services/cluster_registry.go` - existing ClusterRegistry pattern

```go
// services/alert_rule_service.go
func (s *AlertRuleService) SyncRulesToConfigMap(clusterID uint, rules []AlertRule) error {
    client, err := s.registry.GetClientset(clusterID)
    if err != nil {
        return err
    }

    // Generate YAML content
    ruleFile := s.generateRuleFile(rules)
    yamlContent, err := yaml.Marshal(ruleFile)
    if err != nil {
        return err
    }

    // Update ConfigMap
    configmapClient := client.CoreV1().ConfigMaps("monitoring") // namespace
    cm, err := configmapClient.Get(ctx, "prometheus-alert-rules", metav1.GetOptions{})
    if err != nil {
        return err
    }

    cm.Data["rules.yaml"] = string(yamlContent)
    _, err = configmapClient.Update(ctx, cm, metav1.UpdateOptions{})
    return err
}
```

### Pattern 4: Prometheus Reload via kubectl rollout restart

**Why kubectl rollout restart over SIGHUP:**
- More reliable in K8s environment (process may not be accessible directly)
- Native K8s operation, works with RBAC
- Idempotent - safe to call even if no changes

```go
// Trigger reload after ConfigMap update
func (s *AlertRuleService) ReloadPrometheus(clusterID uint) error {
    // Use exec in pod to run: kubectl rollout restart deployment/prometheus -n monitoring
    // OR use client-go's API to trigger reload
    
    // Alternative: Call Prometheus reload API if exposed
    // POST /-/reload requires --web.enable-lifecycle flag
}
```

**Note:** D-10 deferred research - recommend `kubectl rollout restart prometheus -n monitoring` as the implementation choice. SIGHUP and Prometheus API reload are alternatives if rollout restart is not suitable.

### Pattern 5: PromQL Validation via /api/v1/query

**Reference:** `frontend/src/pages/Monitoring/services/monitoringApi.ts` - existing queryPrometheus pattern

```go
// Backend endpoint for validation
func (c *AlertRuleController) ValidatePromQL(ctx *gin.Context) {
    query := ctx.Query("query")
    env := ctx.Query("env") // dev/staging/prod

    // Get Prometheus URL from config
    promSvc := services.NewPrometheusConfigService(s.db)
    cfg, err := promSvc.GetByEnv(env)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, errors.New("ERR_NO_PROMETHEUS_CONFIG", ...))
        return
    }

    // Call /api/v1/query with limit=0 to only validate syntax
    resp, err := http.Get(fmt.Sprintf("%s/api/v1/query?query=%s&limit=0", cfg.URL, url.QueryEscape(query)))
    // Parse response - if status=="success", query is valid
}
```

### Anti-Patterns to Avoid

- **Don't validate PromQL by parsing it yourself** - Use Prometheus API (D-06)
- **Don't write raw SQL for AlertRule CRUD** - Use GORM like other models
- **Don't update ConfigMap directly with kubectl exec** - Use client-go API
- **Don't skip Prometheus reload** - Rules won't take effect without reload

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JSON serialization | Custom JSON marshal | StringArray from models/alert.go | Already proven pattern |
| K8s ConfigMap update | Raw HTTP to K8s API | client-go from ClusterRegistry | Already in use, tested |
| Prometheus rule YAML | String concatenation | gopkg.in/yaml.v3 | Handles escaping, quoting correctly |
| PromQL validation | Regex or parser | Prometheus /api/v1/query | Source of truth for syntax |

---

## Runtime State Inventory

> Not applicable - Phase 29 is a new feature, not a rename/refactor/migration phase.

---

## Common Pitfalls

### Pitfall 1: ConfigMap Size Limits
**What goes wrong:** ConfigMap max size is 1MB. Too many rules can exceed this.
**Why it happens:** Kubernetes ConfigMap has a 1MB limit.
**How to avoid:** Monitor total rule size; consider splitting rules across multiple ConfigMaps by environment/team.
**Warning signs:** `ConfigMap cluster is invalid: data exceeds 1MiB quota` error.

### Pitfall 2: Prometheus Reload Timing
**What goes wrong:** Rules don't take effect immediately after ConfigMap update.
**Why it happens:** Prometheus checks ConfigMap periodically (default 1m), plus reload time.
**How to avoid:** Explicitly trigger reload via `kubectl rollout restart` or `/-/reload` API.
**Warning signs:** Rules appear in ConfigMap but don't fire in Prometheus.

### Pitfall 3: PromQL Validation Blocking Save
**What goes wrong:** If Prometheus is down, user can't save any rule.
**Why it happens:** Validation is required before save completes.
**How to avoid:** D-07 says user can choose "still save" when Prometheus unreachable - implement this explicitly.

### Pitfall 4: for Duration NULL vs "0"
**What goes wrong:** "for: 0" in Prometheus means "immediate", but NULL might be treated differently.
**Why it happens:** Prometheus expects "for: 0s" or omitting the field for immediate alerts.
**How to avoid:** Store NULL for immediate, render as "0" or omit in YAML output. Test both cases.

---

## Code Examples

### Backend: AlertRule Model

```go
// models/alert_rule.go
package models

import (
    "encoding/json"
    "time"
    "gorm.io/gorm"
)

// AlertRule represents a Prometheus alerting rule
type AlertRule struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(255);not null" json:"name"`
    Expr        string         `gorm:"type:text;not null" json:"expr"`
    ForDuration *string        `gorm:"type:varchar(20)" json:"forDuration"`
    Severity    string         `gorm:"type:varchar(20);not null" json:"severity"`
    Labels      StringArray    `gorm:"type:json" json:"labels"`
    Annotations StringArray    `gorm:"type:json" json:"annotations"`
    Description string         `gorm:"type:text" json:"description"`
    Enabled     bool           `gorm:"default:true" json:"enabled"`
    ClusterID   uint           `gorm:"not null;index" json:"clusterId"`
    CreatedBy   uint           `gorm:"not null" json:"createdBy"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}

func (AlertRule) TableName() string {
    return "alert_rules"
}

// LabelsMap returns labels as map[string]string
func (a *AlertRule) LabelsMap() map[string]string {
    if len(a.Labels) == 0 {
        return make(map[string]string)
    }
    var result map[string]string
    json.Unmarshal([]byte(a.Labels.String()), &result)
    return result
}

// AnnotationsMap returns annotations as map[string]string
func (a *AlertRule) AnnotationsMap() map[string]string {
    if len(a.Annotations) == 0 {
        return make(map[string]string)
    }
    var result map[string]string
    json.Unmarshal([]byte(a.Annotations.String()), &result)
    return result
}
```

### Backend: YAML Rule Generation

```go
// pkg/kube/rule_exporter.go
package kube

import (
    "gopkg.in/yaml.v3"
)

type PrometheusRuleFile struct {
    Groups []RuleGroup `yaml:"groups"`
}

type RuleGroup struct {
    Name  string `yaml:"name"`
    Rules []Rule `yaml:"rules"`
}

type Rule struct {
    Alert       string            `yaml:"alert,omitempty"`
    Expr        string            `yaml:"expr"`
    For         string            `yaml:"for,omitempty"`
    Labels      map[string]string `yaml:"labels,omitempty"`
    Annotations map[string]string `yaml:"annotations,omitempty"`
}

func GenerateRuleYAML(rules []AlertRule) ([]byte, error) {
    ruleFile := PrometheusRuleFile{
        Groups: []RuleGroup{{
            Name:  "som-platform",
            Rules: convertRules(rules),
        }},
    }
    return yaml.Marshal(ruleFile)
}

func convertRules(rules []AlertRule) []Rule {
    result := make([]Rule, 0, len(rules))
    for _, r := range rules {
        if !r.Enabled {
            continue
        }
        rule := Rule{
            Alert:       r.Name,
            Expr:        r.Expr,
            Labels:      r.LabelsMap(),
            Annotations: r.AnnotationsMap(),
        }
        if r.ForDuration != nil && *r.ForDuration != "" {
            rule.For = *r.ForDuration
        }
        if r.Description != "" {
            if rule.Annotations == nil {
                rule.Annotations = make(map[string]string)
            }
            rule.Annotations["description"] = r.Description
        }
        result = append(result, rule)
    }
    return result
}
```

### Backend: PromQL Validation

```go
// services/prometheus_config_svc.go (add new method)
func (s *PrometheusConfigService) ValidatePromQL(query string) error {
    resp, err := http.Get(fmt.Sprintf("%s/api/v1/query?query=%s&limit=0",
        s.cfg.URL, url.QueryEscape(query)))
    if err != nil {
        return err
    }
    defer resp.Body.Close()

    var result struct {
        Status string `json:"status"`
        Error  string `json:"error,omitempty"`
    }
    json.NewDecoder(resp.Body).Decode(&result)

    if result.Status != "success" {
        return errors.New(result.Error)
    }
    return nil
}
```

### Frontend: API Client

```typescript
// frontend/src/api/alertRuleApi.ts
import api from './client';

export interface AlertRule {
  id: number;
  name: string;
  expr: string;
  forDuration?: string;
  severity: 'critical' | 'warning' | 'info';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  description?: string;
  enabled: boolean;
  clusterId: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAlertRuleRequest {
  name: string;
  expr: string;
  forDuration?: string;
  severity: 'critical' | 'warning' | 'info';
  labels: Record<string, string>;
  annotations: Record<string, string>;
  description?: string;
  enabled?: boolean;
  clusterId: number;
}

export const alertRuleApi = {
  list: async (): Promise<AlertRule[]> => {
    const response = await api.get('/alert-rules');
    return response.data.data;
  },

  get: async (id: number): Promise<AlertRule> => {
    const response = await api.get(`/alert-rules/${id}`);
    return response.data.data;
  },

  create: async (data: CreateAlertRuleRequest): Promise<AlertRule> => {
    const response = await api.post('/alert-rules', data);
    return response.data.data;
  },

  update: async (id: number, data: Partial<CreateAlertRuleRequest>): Promise<AlertRule> => {
    const response = await api.put(`/alert-rules/${id}`, data);
    return response.data.data;
  },

  delete: async (id: number): Promise<void> => {
    await api.delete(`/alert-rules/${id}`);
  },

  validate: async (query: string, env: 'dev' | 'staging' | 'prod'): Promise<{ valid: boolean; error?: string }> => {
    const response = await api.get('/alert-rules/validate', {
      params: { query, env },
    });
    return response.data.data;
  },
};
```

### Frontend: Hook Pattern

```typescript
// frontend/src/hooks/useAlertRules.ts
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { alertRuleApi, type CreateAlertRuleRequest } from '../api/alertRuleApi';

export function useAlertRules() {
  return useQuery({
    queryKey: ['alert-rules'],
    queryFn: () => alertRuleApi.list(),
    refetchInterval: 60000, // Poll every minute
  });
}

export function useAlertRule(id: number) {
  return useQuery({
    queryKey: ['alert-rules', id],
    queryFn: () => alertRuleApi.get(id),
    enabled: !!id,
  });
}

export function useCreateAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateAlertRuleRequest) => alertRuleApi.create(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alert-rules'] }),
  });
}

export function useUpdateAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<CreateAlertRuleRequest> }) =>
      alertRuleApi.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alert-rules'] }),
  });
}

export function useDeleteAlertRule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => alertRuleApi.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alert-rules'] }),
  });
}

export function useValidatePromQL() {
  return useMutation({
    mutationFn: ({ query, env }: { query: string; env: 'dev' | 'staging' | 'prod' }) =>
      alertRuleApi.validate(query, env),
  });
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Alert model for Alertmanager webhooks | Separate AlertRule model for Prometheus rules | Phase 29 | Different concepts - Alert = incoming webhook, AlertRule = Prometheus query |
| Hard-coded rule files | ConfigMap with dynamic updates | Phase 29 | Rules can be managed via UI, not just kubectl |
| Manual kubectl edit | K8s API via client-go | Phase 29 | Consistent with existing K8s management pattern |

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Prometheus Pod is named "prometheus" in "monitoring" namespace | Prometheus Reload | If named differently, kubectl rollout restart fails - needs user config |
| A2 | ConfigMap is named "prometheus-alert-rules" | ConfigMap Update | If named differently, sync fails - needs user config |
| A3 | Prometheus reads rule files from ConfigMap mount | ConfigMap Sync | If Prometheus uses other method (e.g., prometheus-operator CRD), approach changes |
| A4 | User can select which K8s cluster to manage rules for | AlertRule Model | If rules should be cluster-agnostic, cluster_id field is unnecessary |

---

## Open Questions

1. **Prometheus reload method**
   - What we know: kubectl rollout restart is reliable, SIGHUP requires exec access to pod
   - What's unclear: Whether prometheus-operator CRD is used (different reload mechanism)
   - Recommendation: Implement kubectl rollout restart; make cluster/namespace configurable

2. **ConfigMap name and namespace**
   - What we know: Need a ConfigMap to store rules
   - What's unclear: What name/namespace the existing Prometheus uses
   - Recommendation: Make configurable via PrometheusConfig model or separate settings

3. **Multiple Prometheus instances**
   - What we know: dev/staging/prod environments have separate Prometheus
   - What's unclear: Should rules sync to all or just the environment where rule was created
   - Recommendation: Sync to the environment/cluster selected when creating the rule

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| MySQL | AlertRule storage | ✓ | 8.0 | — |
| Kubernetes cluster | ConfigMap sync | ✓ | — | User must configure cluster |
| client-go | ConfigMap operations | ✓ | — | REST API fallback |
| Prometheus URL | PromQL validation | ✓ (via config) | — | Optional save per D-07 |
| kubectl | Prometheus reload | ✓ (in cluster) | — | Prometheus /-/reload API |

**Missing dependencies with no fallback:**
- None identified - all features use existing infrastructure

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Go standard testing + existing test patterns |
| Config file | None — follow existing `*_test.go` pattern |
| Quick run command | `go test ./services/... -run AlertRule -v` |
| Full suite command | `go test ./... -v` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Test File |
|--------|----------|-----------|-----------|
| ALERT-01 | List alert rules | Unit | `services/alert_rule_service_test.go` |
| ALERT-02 | Get single rule | Unit | `services/alert_rule_service_test.go` |
| ALERT-03 | Create rule | Unit | `services/alert_rule_service_test.go` |
| ALERT-04 | Update rule | Unit | `services/alert_rule_service_test.go` |
| ALERT-05 | Delete rule | Unit | `services/alert_rule_service_test.go` |
| ALERT-06 | PromQL validation | Unit | `services/alert_rule_service_test.go` |
| ALERT-07 | MySQL storage | Integration | `models/alert_rule_test.go` |
| ALERT-08 | ConfigMap sync | Integration | Requires K8s cluster |

### Wave 0 Gaps
- [ ] `services/alert_rule_service.go` — AlertRuleService with CRUD + sync
- [ ] `services/alert_rule_service_test.go` — Unit tests for service methods
- [ ] `models/alert_rule.go` — AlertRule model
- [ ] `pkg/kube/rule_exporter.go` — YAML generation
- [ ] `controllers/alert_rule_controller.go` — HTTP handlers
- [ ] `routes/alert_rules.go` — Route registration
- [ ] `frontend/src/api/alertRuleApi.ts` — API client
- [ ] `frontend/src/hooks/useAlertRules.ts` — TanStack Query hooks

---

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | JWT (existing middleware) |
| V3 Session Management | yes | JWT (existing middleware) |
| V4 Access Control | yes | Casbin RBAC (existing) |
| V5 Input Validation | yes | Gin Validator + backend re-validation |
| V6 Cryptography | no | No sensitive data encryption needed |

### Known Threat Patterns for AlertRule Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| PromQL injection | Tampering | Prometheus API validates syntax; reject if error |
| ConfigMap data corruption | Tampering | YAML marshaling is safe; validate before write |
| Unauthorized rule modification | Authorization | JWT + Casbin RBAC for all write operations |

---

## Sources

### Primary (HIGH confidence)
- `models/alert.go` — StringArray JSON pattern for labels/annotations
- `services/prometheus_config_svc.go` — Prometheus URL retrieval pattern
- `services/cluster_registry.go` — K8s client access via ClusterRegistry
- `pkg/kube/client.go` — REST config building from kubeconfig
- `routes/monitoring.go` — Route registration pattern

### Secondary (MEDIUM confidence)
- Prometheus alerting rule YAML format — [Prometheus documentation](https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/)
- client-go ConfigMap operations — [kubernetes/client-go](https://github.com/kubernetes/client-go)

### Tertiary (LOW confidence)
- kubectl rollout restart for Prometheus reload — K8s best practice, not explicitly documented as "correct" approach
- ConfigMap naming conventions — Assumed "prometheus-alert-rules", may differ per installation

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — All libraries already in use
- Architecture: MEDIUM — Based on existing patterns, not verified against running system
- Pitfalls: MEDIUM — Based on common K8s/Prometheus issues, not specific project experience

**Research date:** 2026-05-11
**Valid until:** 2026-06-10 (30 days — stable domain)
