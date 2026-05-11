---
phase: 27-k8s
reviewed: 2026-05-11T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - services/workload_service.go
  - controllers/workload_controller.go
  - frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx
findings:
  critical: 0
  warning: 3
  info: 3
  total: 6
status: issues_found
---

# Phase 27: Code Review Report

**Reviewed:** 2026-05-11
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Reviewed three files implementing Kubernetes workload operations: a Go service layer (`workload_service.go`), HTTP controller (`workload_controller.go`), and React frontend (`DeploymentDetailPage.tsx`). The code is generally well-structured with proper error handling patterns, but there are three warnings and three informational issues that should be addressed.

## Warnings

### WR-01: Goroutine leak in GetClusterOverview version fetch

**File:** `services/workload_service.go:108-125`
**Issue:** The goroutine spawned for fetching ServerVersion (line 108) is not cancelled when the 5-second timeout fires. When `time.After(5 * time.Second)` fires and sends to `resultCh`, the goroutine at line 108 continues executing `client.Discovery().ServerVersion()`. If the API server is unresponsive, this goroutine blocks indefinitely until the entire process terminates.

**Fix:**
```go
// Use a context with cancel for the goroutine
ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
defer cancel()

go func() {
    defer wg.Done()
    v, err := client.Discovery().ServerVersion()
    select {
    case <-ctx.Done():
        versionErr = errors.New("version fetch timeout")
        return
    default:
        if err != nil {
            versionErr = apperrors.NormalizeK8sError(err, "")
        } else {
            version = v.GitVersion
        }
    }
}()
```

### WR-02: Incorrect error type for conflict errors causing generic error messages

**File:** `services/workload_service.go:906`
**Issue:** `ScaleDeployment` returns `errors.New("ERR_CONFLICT: resource has been modified by another operation")` for version mismatch. The controller at line 342-346 uses `stderrors.As(err, &domainErr)` to type-assert to `*errors.DomainError`, which will fail because `errors.New()` returns a plain `*errors.errorString`, not a `*DomainError`. The user will receive the generic "系统内部错误，请稍后重试" message instead of a proper conflict error.

**Fix:**
```go
// Use apperrors.New or apperrors.NormalizeK8sError to create proper DomainError
if current.ResourceVersion != resourceVersion {
    return nil, apperrors.New("ERR_CONFLICT", "资源已被其他操作修改，请刷新后重试", apperrors.LayerService, "")
}
```

Same issue at line 942 in `RestartDeployment`.

### WR-03: Concurrent pod deletion in restart-fast continues after first failure but reports only first error

**File:** `controllers/workload_controller.go:380-408`
**Issue:** In the `restart-fast` case, pods are deleted concurrently. If pod A fails but pods B and C succeed, `deleteErr` is set to A's error, `wg.Wait()` returns, and the error is returned. This leaves the deployment in an inconsistent state: some pods are deleted, some remain. The user sees an error but cannot tell which pods were actually deleted.

**Fix:** Consider one of these approaches:
1. **Fail-fast**: Use a shared context with cancellation to stop all goroutines when the first error occurs
2. **Better error reporting**: Return a summary of which pods failed in addition to the first error
3. **Document the behavior**: If partial deletion is acceptable, document this and potentially return partial success

```go
// Example fail-fast approach:
ctx, cancel := context.WithCancel(ctx.Request.Context())
defer cancel()

var wg sync.WaitGroup
var firstErr error
var mu sync.Mutex

for _, pod := range pods.Items {
    wg.Add(1)
    go func(podName string) {
        defer wg.Done()
        err := c.svc.DeletePod(ctx, clusterID, namespace, podName)
        if err != nil {
            mu.Lock()
            if firstErr == nil {
                firstErr = err
                cancel() // Stop other goroutines
            }
            mu.Unlock()
        }
    }(pod.Name)
}
wg.Wait()
```

## Info

### IN-01: Unused fetchQuery result in deleteMutation

**File:** `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx:106-112`
**Issue:** `queryClient.fetchQuery()` is called but its result is not used. The result is discarded with `const _ = await ...` pattern or just `await` without assignment. This adds latency to the delete operation without providing any benefit.

**Fix:**
```javascript
// Simply invalidate the query before or after the mutation
const deleteMutation = useMutation({
  mutationFn: async () => {
    queryClient.invalidateQueries({ queryKey: ['deployment', selectedClusterId, namespace, deployment] });
    return k8sApi.deleteDeployment(selectedClusterId!, namespace, deployment!);
  },
  // ... rest
});
```

### IN-02: Initialization logic in render body

**File:** `frontend/src/pages/Kubernetes/DeploymentDetailPage.tsx:176-178`
**Issue:** Calling `setScaleReplicas` during render (`if (scaleReplicas === 0 && ...)`) is an anti-pattern in React. While it works because the condition becomes false after the first update, it can cause confusion and potential issues if the component's state assumptions change.

**Fix:** Use `useEffect` for initialization:
```javascript
useEffect(() => {
  if (scaleReplicas === 0 && spec.replicas !== undefined && spec.replicas > 0) {
    setScaleReplicas(spec.replicas);
  }
}, [spec.replicas, scaleReplicas]);
```

### IN-03: fmt.Printf used for error logging instead of structured logger

**File:** `services/workload_service.go:472`
**Issue:** Uses `fmt.Printf` for warning log when events fetch fails. This bypasses the centralized structured logging (zap) and goes to stdout. The comment notes this is intentional (WR-02), but the implementation uses print instead of a proper logger.

**Fix:**
```go
// If a logger is available in the service struct:
// s.logger.Warn("failed to fetch events for pod", "namespace", namespace, "pod", podName, "error", err)

// Or if you want to keep the behavior (non-blocking):
// The fmt.Printf is acceptable for a warning that doesn't affect the response,
// but should be replaced with proper structured logging in production
```

---

_Reviewed: 2026-05-11_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_
