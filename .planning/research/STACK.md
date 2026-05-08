# Stack Research: Full-Chain Error Tracking + Structured Logging

**Domain:** Error handling and structured logging enhancements for Go/Gin REST API
**Project:** SOM-Platform v2.0 milestone
**Researched:** 2026-05-08
**Confidence:** HIGH

---

## Executive Summary

The v2.0 milestone requires enhancing error propagation and structured logging. The existing codebase already uses Zap (go.uber.org/zap) for logging. This research identifies minimal additions needed:

1. **No new error handling libraries required** -- Go 1.20+ standard `errors` package with `fmt.Errorf` + `%w` is sufficient
2. **Request ID middleware** -- Add `gin-contrib/requestid` or write custom middleware
3. **Zap enhancement** -- Configure existing Zap with caller skip and function name encoding
4. **Response struct update** -- Add `requestId` to error responses

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| Zap | v1.35.x (current stable) | Structured logging | Already in use; just enhance configuration |
| Go standard `errors` | built-in (Go 1.20+) | Error wrapping with %w, Is(), As() | Sufficient for error chain traversal |
| `gin-contrib/requestid` | latest | Request ID middleware | Gin official ecosystem, minimal footprint |

### Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `github.com/google/uuid` | v1.x | UUID generation | If gin-contrib/requestid insufficient |
| `go.uber.org/zap/exp/zapslog` | (same as zap) | Bridge to slog.Handler | Future migration path to Go 1.21+ slog |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| Zap `AddCallerSkip(N)` | Skip N frames in caller annotation | Critical for wrapper/helper functions |
| Zap `EncoderConfig.FunctionKey` | Include function name in logs | Set `FunctionKey: "func"` in EncoderConfig |
| Zap `ShortCallerEncoder` | Compact file:line format | Preferred over FullCallerEncoder for production |

---

## Installation

```bash
# No new Go dependencies required for error handling
# Go 1.20+ errors package is built-in

# Optional: Request ID middleware (or write custom - see Integration section)
go get github.com/gin-contrib/requestid
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| Standard `errors` package | `cockroachdb/errors` | Only if Sentry integration or PII-free details required |
| `gin-contrib/requestid` | Manual UUID middleware | Only if custom request ID format/header names needed |
| Zap with enhanced config | `zerolog` | Only if microsecond performance critical (zap is already sufficient) |
| Zap + standard errors | `logrus` + `goerr` | Avoid; both are deprecated/maintenance-mode |

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| `pkg/errors` (Dave Cheney) | Go 1.20+ `%w` makes it redundant; maintenance-only | `fmt.Errorf` with `%w` |
| `goerr` | Redundant with Go 1.20+ error handling | Standard `errors.Is/As` |
| `logrus` | In maintenance mode since 2021 | Zap (already in use) |
| Custom error wrapper types | Unnecessary complexity | Standard library is sufficient |

---

## Integration with Existing Code

### Current State (from codebase inspection)

**pkg/logger/logger.go** -- Basic production config, no caller skip:
```go
cfg := zap.NewProductionConfig()
logger, err = cfg.Build()  // Missing AddCallerSkip
```

**middleware/recovery.go** -- Panic recovery with basic logging:
```go
logger.L().Error("panic recovered",
    zap.Any("error", err),
    zap.String("path", c.Request.URL.Path),
    zap.String("method", c.Request.Method),
    zap.String("stack", string(debug.Stack())),
)
```

**pkg/response/response.go** -- No request ID in error responses:
```go
func Error(c *gin.Context, httpCode int, message string) {
    c.JSON(httpCode, gin.H{
        "code":    httpCode,
        "message": message,
        "data":    nil,
    })
}
```

---

### Recommended Changes

#### 1. Enhanced Zap Logger Configuration

Modify `pkg/logger/logger.go`:

```go
package logger

import (
    "go.uber.org/zap"
    "go.uber.org/zap/zapcore"
)

var logger *zap.Logger

func Init(level string, enableCaller bool) {
    var zapLevel zapcore.Level
    switch level {
    case "debug":
        zapLevel = zapcore.DebugLevel
    case "info":
        zapLevel = zapcore.InfoLevel
    case "warn":
        zapLevel = zapcore.WarnLevel
    case "error":
        zapLevel = zapcore.ErrorLevel
    default:
        zapLevel = zapcore.InfoLevel
    }

    cfg := zap.NewProductionConfig()
    cfg.Level = zap.NewAtomicLevelAt(zapLevel)

    // Add function name to logs
    cfg.EncoderConfig.FunctionKey = "func"

    // Configure caller encoding
    cfg.EncoderConfig.CallerKey = "caller"

    var err error
    // AddCallerSkip(1) to skip logger wrapper frames
    // Use WithOptions to apply caller skip
    logger = zap.New(cfg.Build(),
        zap.AddCallerSkip(1),
        zap.AddStacktrace(zapcore.ErrorLevel),
    )
}

func L() *zap.Logger {
    return logger
}
```

#### 2. Request ID Middleware

Create `middleware/requestid.go`:

```go
package middleware

import (
    "github.com/gin-gonic/gin"
    "github.com/google/uuid"
)

const RequestIdKey = "X-Request-ID"

func RequestId() gin.HandlerFunc {
    return func(c *gin.Context) {
        requestId := c.GetHeader(RequestIdKey)
        if requestId == "" {
            requestId = uuid.New().String()
        }
        c.Set(RequestIdKey, requestId)
        c.Header(RequestIdKey, requestId)
        c.Next()
    }
}
```

Register in `routes/router.go`:

```go
func Setup(...) *gin.Engine {
    r := gin.New()
    r.Use(middleware.RequestId())      // Add request ID propagation
    r.Use(middleware.Recovery())
    r.Use(middleware.CorsMiddleware())
    // ...
}
```

#### 3. Enhanced Response with Request ID

Update `pkg/response/response.go`:

```go
package response

import (
    "net/http"

    "github.com/gin-gonic/gin"
    "github.com/google/uuid"
)

const RequestIdKey = "X-Request-ID"

func Success(c *gin.Context, data interface{}) {
    requestId, _ := c.Get(RequestIdKey)
    c.JSON(http.StatusOK, gin.H{
        "code":      0,
        "message":   "success",
        "data":      data,
        "requestId": requestId,
    })
}

func Error(c *gin.Context, httpCode int, message string) {
    requestId, exists := c.Get(RequestIdKey)
    if !exists {
        requestId = uuid.New().String()
    }
    c.JSON(httpCode, gin.H{
        "code":      httpCode,
        "message":   message,
        "data":      nil,
        "requestId": requestId,
    })
}
```

#### 4. Error Wrapping Pattern (Best Practice)

Use `fmt.Errorf` with `%w` for error wrapping (Go 1.20+):

```go
import "fmt"

// In service layer
func (s *SomeService) DoSomething(ctx context.Context, id uint) error {
    err := s.repo.Fetch(ctx, id)
    if err != nil {
        if errors.Is(err, sql.ErrNoRows) {
            return fmt.Errorf("SomeService.DoSomething id=%d: %w", id, err)
        }
        return fmt.Errorf("SomeService.DoSomething: %w", err)
    }
    return nil
}

// In controller layer - check wrapped errors
err := s.service.DoSomething(c.Request.Context(), id)
if err != nil {
    if errors.Is(err, sql.ErrNoRows) {
        response.Error(c, 404, "resource not found")
        return
    }
    logger.L().Error("DoSomething failed",
        zap.Error(err),
        zap.Uint("id", id),
        zap.String("requestId", c.GetString("X-Request-ID")),
    )
    response.Error(c, 500, "internal error")
    return
}
```

#### 5. Enhanced Recovery Middleware with Request ID

Update `middleware/recovery.go`:

```go
package middleware

import (
    "runtime/debug"

    "github.com/gin-gonic/gin"
    "github.com/google/uuid"
    "go.uber.org/zap"

    "som-platform/pkg/logger"
    "som-platform/pkg/response"
)

func Recovery() gin.HandlerFunc {
    return func(c *gin.Context) {
        defer func() {
            if err := recover(); err != nil {
                requestId, exists := c.Get("X-Request-ID")
                if !exists {
                    requestId = uuid.New().String()
                }

                logger.L().Error("panic recovered",
                    zap.Any("error", err),
                    zap.String("path", c.Request.URL.Path),
                    zap.String("method", c.Request.Method),
                    zap.String("requestId", requestId.(string)),
                    zap.String("stack", string(debug.Stack())),
                )

                c.JSON(500, gin.H{
                    "code":      500,
                    "message":   "internal server error",
                    "data":      nil,
                    "requestId": requestId,
                })
                c.Abort()
            }
        }()
        c.Next()
    }
}
```

---

## Stack Patterns by Variant

**If using Zap production config (current situation):**
- Use `zap.NewProductionConfig()` with customized `EncoderConfig`
- Set `FunctionKey: "func"` to capture function names
- Use `ShortCallerEncoder` (default) for production
- Add `zap.AddCallerSkip(1)` via `WithOptions` for wrapper functions

**If adding request-scope logger:**
```go
func getLoggerWithRequestId(c *gin.Context) *zap.Logger {
    requestId, _ := c.Get("X-Request-ID")
    return logger.L().With(zap.String("requestId", requestId.(string)))
}
```

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| Zap v1.35.x | Go 1.20+ | Current stable; verified via Context7 |
| Go standard errors | Go 1.20+ | Built-in |
| gin-contrib/requestid | Gin v1.10.x | Verified compatible |
| github.com/google/uuid | Go 1.17+ | Pure Go, no dependencies |

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| No new error handling deps | HIGH | Go 1.20+ standard library sufficient |
| Zap caller skip pattern | HIGH | Verified via Context7 documentation |
| Request ID middleware | HIGH | Standard pattern, minimal complexity |
| Integration with existing code | HIGH | Inspected existing logger.go, recovery.go, response.go |

---

## Sources

- [Context7: /uber-go/zap](https://context7.com/uber-go/zap) -- Zap caller skip, function key, production config (HIGH confidence)
- [Context7: /gin-gonic/gin](https://context7.com/gin-gonic/gin) -- Gin middleware context, recovery patterns (HIGH confidence)
- [Context7: /golang/go](https://context7.com/golang/go) -- Go errors.Is, errors.As, fmt.Errorf %w (HIGH confidence)
- [Context7: /cockroachdb/errors](https://context7.com/cockroachdb/errors) -- Error wrapping alternatives (MEDIUM confidence; alternative not needed)

---
*Stack research for: Full-chain error tracking and structured logging*
*Researched: 2026-05-08*
