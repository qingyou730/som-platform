# Stack Research: v2.1 K8s Detail Pages + Alert Rules + Execution History + Dashboard

**Domain:** SOM-Platform v2.1 milestone features
**Project:** SOM-Platform
**Researched:** 2026-05-09
**Confidence:** MEDIUM-HIGH

---

## Executive Summary

The v2.1 milestone requires K8s resource detail pages with actions, Prometheus alert rule management, execution history enhancements, and dashboard real-time updates. Analysis shows:

1. **No new backend libraries required** -- Existing `client-go v0.32.0` supports all K8s operations (Get, Watch, GetLogs, Patch, Delete). Existing SSE implementation handles real-time updates.
2. **Optional Prometheus v1 API client** -- `prometheus/client_golang v1.14+` provides typed client for `/api/v1/rules`, but existing custom HTTP client suffices for read-only operations.
3. **Frontend state management** -- Existing Zustand v5 + TanStack Query v5 cover all real-time dashboard needs with `refetchInterval`.

---

## Recommended Stack

### Core Technologies (v2.1 Additions)

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| `prometheus/client_golang` | v1.14+ | Prometheus v1 API typed client | Official Prometheus library. Provides typed `Rules()`, `Alerts()`, `Targets()` methods. **Optional** -- existing custom HTTP client in `pkg/monitoring/prometheus.go` already works for queries. |
| `k8s.io/client-go/watch` (existing) | v0.32.0 | K8s Watch interface | Already available via client-go. For real-time K8s resource updates on detail pages. No new dependency. |

### Core Technologies (Already in Use)

| Technology | Version | Purpose |
|------------|---------|---------|
| `k8s.io/client-go` | v0.32.0 | K8s typed client for all resource operations |
| `k8s.io/api/apps/v1` | v0.32.0 | Apps API types (Deployment, StatefulSet, HPA) |
| `k8s.io/api/core/v1` | v0.32.0 | Core API types (Pod, Service, ConfigMap, Secret) |
| `coder/websocket` | v1.8.14 | WebSocket support (already in use) |
| SSE (Gin streaming) | built-in | Server-Sent Events (already implemented in workload_service.go) |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `github.com/prometheus/alertmanager` | v0.28+ | Alertmanager API v2 client | Only if building Alertmanager alert management (silences, receivers). **Not required** for Prometheus rule display. |
| `github.com/google/uuid` | v1.x | UUID generation | Already in go.mod. For generating request IDs. |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `swag` | API docs from Go comments | Already in project. For documenting new endpoints (K8s detail actions, alert rules CRUD). |

---

## No New Libraries Required

The existing stack already covers v2.1 requirements:

| Feature | Existing Support | Missing Capabilities |
|---------|-----------------|----------------------|
| K8s resource detail pages | `client-go v0.32.0` with typed clients | None -- Get, List, Watch, GetLogs all available |
| K8s resource actions (scale, restart, delete) | `client-go v0.32.0` Patch/Delete | None -- Scale via `AppsV1().Deployments().UpdateScale()` |
| Dashboard real-time stats | SSE + `coder/websocket` | None -- implement polling endpoint + use TanStack Query `refetchInterval` |
| Prometheus rule queries | Custom HTTP client in `pkg/monitoring/prometheus.go` | None -- can call `/api/v1/rules` with existing client |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `k8s.io/client-go/informers` | Overkill for detail pages. Informers are for controllers watching many resources with caching. | Direct `client-go` Get/Watch methods |
| Separate Alertmanager client | Not needed unless building Alertmanager integration. Prometheus `/api/v1/rules` suffices for rule display. | Existing Prometheus HTTP client |
| `gorilla/websocket` | Project already uses `coder/websocket`. Gorilla is archived (last release 2022). | `coder/websocket` v1.8.14 (existing) |
| Additional state management | Zustand v5 + TanStack Query v5 cover all needs | TanStack Query `useQuery` with `refetchInterval` for polling |

---

## Stack Patterns by Variant

**If adding Prometheus v1 API typed client:**
```go
import (
    "github.com/prometheus/client_golang/api"
    v1 "github.com/prometheus/client_golang/api/prometheus/v1"
)

// Replace existing custom client
client, _ := api.NewClient(api.Config{Address: "http://prometheus:9090"})
v1api := v1.NewAPI(client)

// Type-safe method calls
rules, warnings, err := v1api.Rules(ctx)
alerts, warnings, err := v1api.Alerts(ctx)
```
- Use when: Need type-safe Prometheus API access, future metrics instrumentation
- Skip when: Existing custom HTTP client works fine

**If adding real-time K8s resource updates on detail pages:**
```go
// Backend: Watch via client-go
watcher, err := client.CoreV1().Pods(namespace).Watch(ctx, metav1.ListOptions{
    FieldSelector: fmt.Sprintf("metadata.name=%s", podName),
})

// Frontend: SSE or polling via TanStack Query
const { data } = useQuery({
    queryKey: ['pod', clusterId, namespace, podName],
    queryFn: () => k8sApi.getPod(clusterId, namespace, podName),
    refetchInterval: 30000, // 30s polling for detail pages
})
```
- Use when: Detail pages need live resource status
- Skip when: Static detail view sufficient

**If dashboard needs WebSocket for real-time stats:**
```go
// Already available via coder/websocket
// See services/execution_service.go for WebSocket implementation pattern
```
- Use SSE for dashboard stats (simpler, one-way)
- Use WebSocket only if bidirectional communication needed

---

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `client-go v0.32.0` | K8s 1.26-1.32 clusters | If supporting older clusters (1.26+), client-go 0.32 works |
| `prometheus/client_golang v1.14+` | Prometheus 2.39+ | API v1 client requires Prometheus 2.39+ for full features |
| `Gin v1.12.0` | Go 1.24+ | Already using Go 1.25.0 in go.mod |
| `coder/websocket v1.8.14` | All modern browsers | WebSocket 1.8.14 supports permessage-deflate |

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Existing custom Prometheus client | `prometheus/client_golang` v1 API | Only if prefer type-safe API or need future metrics instrumentation |
| SSE for dashboard stats | WebSocket for all real-time | SSE simpler for one-way server push; WebSocket only if bidirectional needed |
| Client-go Watch for real-time K8s | Informers for caching | Informers only for controllers; overkill for detail pages |

---

## Installation

```bash
# Optional: Prometheus v1 API client (if choosing typed client over custom HTTP)
go get github.com/prometheus/client_golang@v1.14.0

# Optional: Alertmanager client (only if building Alertmanager integration)
go get github.com/prometheus/alertmanager@v0.28.0

# Frontend: no new packages needed
# Existing Zustand v5 + TanStack Query v5 cover all needs
```

---

## Sources

- [Context7: prometheus/client_golang](https://context7.com/prometheus/client_golang) -- API v1 client capabilities, Rules/Alerts support (HIGH confidence)
- [Context7: kubernetes/client-go](https://context7.com/kubernetes/client-go) -- Watch, GetLogs, Informers patterns (HIGH confidence)
- [Context7: prometheus/alertmanager](https://context7.com/prometheus/alertmanager) -- Alertmanager API v2 endpoints (MEDIUM confidence)
- Existing codebase: `pkg/monitoring/prometheus.go`, `services/workload_service.go`, `go.mod`

---
*Stack research for: SOM-Platform v2.1 K8s detail pages, alert rules, execution history, dashboard*
*Researched: 2026-05-09*
