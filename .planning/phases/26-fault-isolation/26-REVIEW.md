---
phase: 26-fault-isolation
reviewed: 2026-05-09T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - controllers/workload_controller.go
  - pkg/response/partial.go
  - services/workload_service.go
findings:
  critical: 0
  warning: 4
  info: 2
  total: 6
status: issues_found
---
# Phase 26: Code Review Report

**Reviewed:** 2026-05-09
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Reviewed 3 files in the K8s workload management layer. Found several issues including potential goroutine leaks, error swallowing, and silent parsing failures. The code generally follows good practices for partial error handling and timeout isolation, but has some issues that could cause resource leaks or degraded user experience.

## Warnings

### WR-01: Goroutine leak in version fetch timeout path

**File:** `services/workload_service.go:92-118`
**Issue:** When the 5-second timeout fires for the version fetch, the outer goroutine returns but the inner goroutine (lines 100-106) is still blocked trying to send on `resultCh`. Since `resultCh` is unbuffered and no receiver exists after the select has already fired, the inner goroutine leaks indefinitely.

**Fix:**
```go
// Add buffered channel to prevent goroutine leak
resultCh := make(chan versionResult, 1)
go func() {
    v, err := client.Discovery().ServerVersion()
    if err != nil {
        resultCh <- versionResult{err: err}
    } else {
        resultCh <- versionResult{gitVersion: v.GitVersion}
    }
}()
select {
case <-time.After(5 * time.Second):
    versionErr = errors.New("version fetch timeout")
case res := <-resultCh:
    // ... handle result
}
```
Change line 99 from `make(chan versionResult, 1)` to use a buffered channel.

### WR-02: Error ignored in GetPod events listing

**File:** `services/workload_service.go:460`
**Issue:** The events list error is silently ignored with `_`. If events fail to load, the user gets no indication of this failure.

**Fix:**
```go
events, err := client.CoreV1().Events(namespace).List(ctx, *eventOpts)
if err != nil {
    // Log warning but don't fail - pod details are still valuable
    // Optionally: log.Printf("warning: failed to fetch events: %v", err)
}
```

### WR-03: strconv.Atoi error silently ignored in all controller methods

**File:** `controllers/workload_controller.go:145,208,271,334,364`
**Issue:** In multiple methods (ListPods, ListDeployments, ListServices, ListConfigMaps, ListSecrets), `strconv.Atoi` errors are silently ignored with `_`. If a user passes an invalid `limit` query parameter like `?limit=abc`, the error is ignored and an undefined value is used.

**Fix:**
```go
limit, err := strconv.Atoi(ctx.DefaultQuery("limit", "20"))
if err != nil {
    limit = 20 // Fall back to default on invalid input
}
```

### WR-04: ServerVersion does not respect request context timeout

**File:** `services/workload_service.go:101`
**Issue:** The `client.Discovery().ServerVersion()` call is a blocking call that does not accept a context parameter. If the API server is slow to respond, this call could hang indefinitely despite the 5-second timeout wrapper, because the timeout only applies to the select, not to the actual ServerVersion call itself.

**Fix:** This is a limitation of the K8s client library. Document this behavior and consider adding an overall request deadline using the parent context.

## Info

### IN-01: Missing flush in SSE streaming for certain Gin configurations

**File:** `services/workload_service.go:801`
**Issue:** `c.Writer.Flush()` is called after each log line write, but in certain proxy configurations (nginx with buffering), this may not be sufficient for real-time streaming. The flush behavior can be dependent on Gin version and proxy settings.

**Suggestion:** Consider adding `c.Writer.Flush()` with a note that for production, buffer settings on any reverse proxies should be configured appropriately for SSE.

### IN-02: Hardcoded SSE CORS header allows all origins

**File:** `services/workload_service.go:793`
**Issue:** `Access-Control-Allow-Origin: *` is hardcoded for the log streaming endpoint. While acceptable for an internal operations platform, this could be made configurable for production deployments with stricter CORS requirements.

**Suggestion:** Consider making the CORS origin configurable via environment variable or configuration file rather than hardcoded wildcard.

---

_Reviewed: 2026-05-09_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
