# Phase 1: Foundation & Auth - Research

**Researched:** 2026-04-21
**Domain:** Go/Gin backend auth, React frontend scaffold, RBAC, audit logging
**Confidence:** MEDIUM-HIGH

## Summary

Phase 1 is a greenfield build of the SOM-Platform foundation. It must deliver: project scaffolding (Go+Gin backend, React+Vite frontend, MySQL schema), complete user authentication flow (register, login, password reset, session persistence, logout), RBAC permission system, audit logging middleware, unified API response format, external service timeout/circuit-breaker protection, and an Aliyun-console-style responsive UI.

Prior research (STACK.md, ARCHITECTURE.md, PITFALLS.md) provides a solid foundation. Key updates from version verification: Gin latest is v1.12.0 (not v1.10.x), gin-jwt/v2 is v2.10.3, casbin gorm-adapter/v3 is v3.41.0. Environment has Go 1.22.12 installed, but CLAUDE.md requires Go 1.24+ -- this is a **blocking gap** that must be resolved before implementation.

**Primary recommendation:** Use Gin v1.12.0 + gin-jwt/v2 v2.10.3 + Casbin v2 with gorm-adapter/v3 for the auth/RBAC stack. Implement audit logging as Gin middleware that intercepts all non-GET requests. Frontend uses Vite + React 19 + TailwindCSS 4 + Ant Design 5 with React Router v7 for auth-protected routing.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| AUTH-01 | 用户可以用邮箱和密码注册账号 | gin-jwt + bcrypt pattern; User model with email/password fields; POST /api/auth/register endpoint |
| AUTH-02 | 用户可以用邮箱和密码登录 | gin-jwt LoginHandler; JWT access+refresh token flow; POST /api/auth/login endpoint |
| AUTH-03 | 用户可以重置密码（通过邮箱验证） | Password reset token table; email service interface (stub for v1); POST /api/auth/reset-password |
| AUTH-04 | 用户登录状态在浏览器刷新后保持 | JWT stored in localStorage/cookie; RefreshHandler in gin-jwt; frontend Axios interceptor for token refresh |
| AUTH-05 | 用户可以从任何页面退出登录 | gin-jwt LogoutHandler; frontend clears tokens; POST /api/auth/logout |
| AUTHZ-01 | 系统支持基于角色的权限控制(RBAC) | Casbin RBAC model; gorm-adapter/v3 for policy storage; casbin middleware for Gin |
| AUTHZ-02 | 不同角色看到不同的菜单项 | Menu API filtered by casbin policy; frontend sidebar reads menu permissions from user context |
| AUTHZ-03 | 不同角色有不同的操作权限 | Casbin enforce() on each route; permission = role + resource + action |
| AUTHZ-04 | 预留LDAP认证接口（v2实现） | AuthProvider interface with LocalProvider implementation; LDAPProvider stub; factory pattern |
| SYS-01 | 记录所有写操作的审计日志 | AuditLog middleware; intercept POST/PUT/DELETE; record user, timestamp, method, path, status, requestBody |
| SYS-02 | 可配置的侧边栏导航菜单 | Menu table in DB; API returns menu tree per role; frontend renders dynamic sidebar |
| SYS-03 | 统一的API响应格式 {code, message, data} | Response helper functions (Success/Error); Gin middleware for panic recovery |
| SYS-04 | 外部服务调用超时和熔断保护 | resty/v2 with timeout config; gobreaker or sony/gobreaker for circuit breaker; middleware pattern |
| UI-01 | 前端界面风格类似阿里云控制台 | Ant Design ProComponents or custom layout; dark sidebar + white content area; TailwindCSS utility classes |
| UI-02 | 响应式布局，支持不同屏幕尺寸 | CSS Grid/Flexbox; Ant Design responsive Grid; TailwindCSS responsive prefixes |
| UI-03 | 统一的加载状态和错误处理展示 | React Query (TanStack Query) loading/error states; global error boundary; Ant Design Spin/Skeleton |
</phase_requirements>

## Standard Stack

### Core (Backend)
| Library | Verified Version | Purpose | Why Standard |
|---------|-----------------|---------|--------------|
| github.com/gin-gonic/gin | v1.12.0 | HTTP framework | Lightweight, high-performance, mature ecosystem; verified via Go proxy |
| github.com/appleboy/gin-jwt/v2 | v2.10.3 | JWT auth middleware | Gin ecosystem standard; refresh token, identity key support |
| gorm.io/gorm | latest (v1.25.x range) | ORM | Most popular Go ORM; AutoMigrate for rapid development |
| github.com/casbin/casbin/v2 | v2.x | RBAC engine | Multi-model support (RBAC/ABAC/ACL); LDAP extensibility |
| github.com/casbin/gorm-adapter/v3 | v3.41.0 | Casbin storage | GORM-backed policy storage; verified via Go proxy |
| golang.org/x/crypto | latest | bcrypt | Standard library password hashing |
| go.uber.org/zap | latest | Structured logging | Zero-allocation, high-performance logging |
| github.com/spf13/viper | v1.21.0 | Config management | Multi-format; K8s ConfigMap compatible; verified via Go proxy |
| github.com/go-playground/validator/v10 | v10.30.2 | Request validation | Gin default validator; verified via Go proxy |
| github.com/gin-contrib/cors | latest | CORS | Frontend-backend separation |
| github.com/redis/go-redis/v9 | v9.18.0 | Redis client | Official Go client; verified via Go proxy |

### Core (Frontend)
| Library | Verified Version | Purpose | Why Standard |
|---------|-----------------|---------|--------------|
| react | 19.2.5 | UI framework | Project locked; verified via npm |
| typescript | 5.x | Type safety | Reduces runtime errors |
| vite | 8.0.9 | Build tool | Fast HMR; 2025/2026 standard; verified via npm |
| tailwindcss | 4.2.3 | Utility CSS | Project locked; verified via npm |
| antd | 6.3.6 | UI component lib | Console-style UI; Table/Form/Layout; verified via npm |
| react-router | 7.14.1 | Routing | Standard React routing; verified via npm |
| @tanstack/react-query | 5.99.2 | Data fetching/caching | API-heavy apps essential; verified via npm |
| zustand | 5.0.12 | State management | Lightweight alternative to Redux; verified via npm |

### Supporting
| Library | Purpose | When to Use |
|---------|---------|-------------|
| golang-migrate/v4 (v4.19.1) | DB migrations | Version-controlled schema changes |
| swag | Swagger docs | Generate API docs from Go comments |
| gobreaker (sony/gobreaker) | Circuit breaker | External service call protection |
| go-resty/resty/v2 | HTTP client | External API calls with retry/timeout |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| gin-jwt/v2 | Custom JWT middleware | gin-jwt handles refresh, token lookup, identity extraction; custom adds no value |
| Casbin | Self-built RBAC | Pitfall: repeating what Casbin already solves; LDAP migration harder |
| Ant Design | shadcn/ui | shadcn is lighter but lacks ProComponents (Table/Form/Layout) needed for console UI |
| go-redis/v9 | Redis + redigo | go-redis is official recommendation; better API and maintenance |

**Installation (Backend):**
```bash
mkdir -p som-platform && cd som-platform
go mod init som-platform
go get github.com/gin-gonic/gin@v1.12.0
go get github.com/appleboy/gin-jwt/v2@v2.10.3
go get gorm.io/gorm gorm.io/driver/mysql
go get github.com/casbin/casbin/v2 github.com/casbin/gorm-adapter/v3@v3.41.0
go get golang.org/x/crypto
go get go.uber.org/zap
go get github.com/spf13/viper@v1.21.0
go get github.com/gin-contrib/cors
go get github.com/redis/go-redis/v9@v9.18.0
go get github.com/go-playground/validator/v10@v10.30.2
go get github.com/golang-migrate/migrate/v4
go get github.com/sony/gobreaker
```

**Installation (Frontend):**
```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install antd @ant-design/icons react-router-dom@7 @tanstack/react-query zustand
npm install -D tailwindcss @tailwindcss/vite
```

## Architecture Patterns

### Recommended Project Structure
```
som-platform/
├── main.go                     # Entry point, server init
├── config/
│   └── config.go               # Viper config loading
├── routes/
│   ├── router.go               # Main router setup
│   ├── auth.go                 # Auth routes (login, register, etc.)
│   ├── user.go                 # User management routes
│   └── menu.go                 # Menu routes
├── controllers/
│   ├── auth_controller.go      # Auth handlers
│   ├── user_controller.go      # User CRUD handlers
│   └── menu_controller.go      # Menu handlers
├── services/
│   ├── auth_service.go         # Auth business logic
│   ├── user_service.go         # User business logic
│   └── casbin_service.go       # RBAC service
├── models/
│   ├── user.go                 # User GORM model
│   ├── role.go                 # Role model
│   ├── menu.go                 # Menu model
│   ├── audit_log.go            # Audit log model
│   └── casbin_rule.go          # Casbin rules (auto-managed)
├── middleware/
│   ├── jwt.go                  # JWT auth middleware
│   ├── casbin.go               # Casbin RBAC middleware
│   ├── audit.go                # Audit logging middleware
│   ├── cors.go                 # CORS config
│   └── recovery.go             # Panic recovery
├── pkg/
│   ├── response/
│   │   └── response.go         # Unified {code, message, data} response
│   ├── logger/
│   │   └── logger.go           # Zap logger setup
│   └── breaker/
│       └── breaker.go          # Circuit breaker wrapper
└── frontend/
    ├── src/
    │   ├── App.tsx
    │   ├── main.tsx
    │   ├── api/                # API client (axios + interceptors)
    │   ├── components/         # Shared components
    │   ├── layouts/            # MainLayout (sidebar + header + content)
    │   ├── pages/              # Login, Register, Dashboard, etc.
    │   ├── hooks/              # useAuth, usePermissions
    │   ├── stores/             # Zustand stores
    │   └── types/              # TypeScript interfaces
    └── vite.config.ts
```

### Pattern 1: JWT Authentication Flow
**What:** Access token (short-lived, 15min) + Refresh token (long-lived, 7days) via gin-jwt
**When to use:** All authenticated API endpoints
**Example:**
```go
// gin-jwt middleware configuration
authMiddleware, err := jwt.New(&jwt.GinJWTMiddleware{
    Realm:       "som-platform",
    Key:         []byte(secretKey),
    Timeout:     time.Minute * 15,
    MaxRefresh:  time.Hour * 24 * 7,
    IdentityKey: "userId",
    PayloadFunc: func(data interface{}) jwt.MapClaims {
        if v, ok := data.(*models.User); ok {
            return jwt.MapClaims{
                "userId": v.ID,
                "role":   v.Role,
            }
        }
        return jwt.MapClaims{}
    },
    IdentityHandler: func(c *gin.Context) interface{} {
        claims := jwt.ExtractClaims(c)
        return &models.User{ID: uint(claims["userId"].(float64))}
    },
    Unauthorized: func(c *gin.Context, code int, message string) {
        response.Error(c, code, message)
    },
    TokenLookup:   "header: Authorization, query: token, cookie: jwt",
    TokenHeadName: "Bearer",
    SendCookie:    true,
})
```

### Pattern 2: Casbin RBAC Integration
**What:** Casbin enforcer with GORM adapter; model defines RBAC with roles and resources
**When to use:** Every API route that requires permission checking
**Example:**
```go
// Casbin model configuration
const modelText = `
[request_definition]
r = sub, obj, act

[policy_definition]
p = sub, obj, act

[role_definition]
g = _, _

[policy_effect]
e = some(where (p.eft == allow))

[matchers]
m = g(r.sub, p.sub) && keyMatch(r.obj, p.obj) && r.act == p.act
`

// Gin middleware
func CasbinMiddleware(enforcer *casbin.Enforcer) gin.HandlerFunc {
    return func(c *gin.Context) {
        user, _ := c.Get("userId")
        obj := c.Request.URL.Path
        act := c.Request.Method

        ok, _ := enforcer.Enforce(fmt.Sprintf("%v", user), obj, act)
        if !ok {
            response.Error(c, 403, "permission denied")
            c.Abort()
            return
        }
        c.Next()
    }
}
```

### Pattern 3: Unified API Response
**What:** All responses use `{code, message, data}` structure
**When to use:** Every API endpoint; no exceptions
**Example:**
```go
// pkg/response/response.go
type Response struct {
    Code    int         `json:"code"`
    Message string      `json:"message"`
    Data    interface{} `json:"data"`
}

func Success(c *gin.Context, data interface{}) {
    c.JSON(http.StatusOK, Response{Code: 0, Message: "success", Data: data})
}

func Error(c *gin.Context, httpCode int, message string) {
    c.JSON(httpCode, Response{Code: httpCode, Message: message, Data: nil})
}
```

### Pattern 4: Audit Log Middleware
**What:** Intercepts all non-GET requests; logs user, action, target, result
**When to use:** Applied globally; skips only health-check endpoints
**Example:**
```go
func AuditLog() gin.HandlerFunc {
    return func(c *gin.Context) {
        if c.Request.Method == http.MethodGet {
            c.Next()
            return
        }
        start := time.Now()
        c.Next()

        userId, _ := c.Get("userId")
        go func() {
            models.CreateAuditLog(&models.AuditLog{
                UserID:    userId.(uint),
                Action:    c.Request.Method,
                Target:    c.Request.URL.Path,
                Status:    c.Writer.Status(),
                Duration:  time.Since(start).Milliseconds(),
                CreatedAt: time.Now(),
            })
        }()
    }
}
```

### Pattern 5: LDAP Interface (Placeholder)
**What:** AuthProvider interface allowing LocalProvider now, LDAPProvider later
**When to use:** Auth service design from day one
**Example:**
```go
type AuthProvider interface {
    Authenticate(email, password string) (*models.User, error)
    Name() string
}

type LocalProvider struct{}
func (p *LocalProvider) Authenticate(email, password string) (*models.User, error) {
    // bcrypt comparison
}

// v2: LDAPProvider implements same interface
type LDAPProvider struct{}
func (p *LDAPProvider) Authenticate(email, password string) (*models.User, error) {
    // LDAP bind + search
}
```

### Anti-Patterns to Avoid
- **Direct SQL in controllers:** All DB access must go through models/ layer
- **Storing password in plain text:** Always bcrypt hash; never log passwords
- **Custom JWT implementation:** gin-jwt handles edge cases (refresh, expiry, token lookup)
- **Casbin policy in code:** Store in DB via gorm-adapter; manage via API, not config files
- **Missing CORS in dev:** Configure cors middleware from day one
- **Ignoring audit logs:** Write middleware intercepts from day one; retrofitting is painful

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| JWT token management | Custom JWT encode/decode | gin-jwt/v2 | Handles refresh, expiry, token lookup, cookie/header/query |
| RBAC permission engine | Custom role-permission tables | Casbin + gorm-adapter | RBAC/ABAC model, LDAP migration path, policy management API |
| Password hashing | Custom crypto | golang.org/x/crypto bcrypt | Timing-attack resistant, salt handling, cost factor |
| Circuit breaker | Custom retry logic | sony/gobreaker | State machine (closed/open/half-open), configurable thresholds |
| HTTP client with retry | Custom retry wrapper | go-resty/resty/v2 | Retry, timeout, auth header management built-in |
| Request validation | Manual field checking | go-playground/validator/v10 | Struct tags, Gin integration, custom validators |
| Structured logging | fmt.Println / log.Println | go.uber.org/zap | Zero-alloc, levels, structured fields, rotation |
| Config management | os.Getenv scattered everywhere | spf13/viper | YAML/JSON/env, K8s ConfigMap, type-safe access |
| Frontend form handling | Manual state management | Ant Design Form + useForm | Validation, submission, error display, layout |

**Key insight:** Every "simple" auth/RBAC feature has deep edge cases (token refresh race conditions, permission inheritance, password reset flow). Libraries handle these. Custom solutions fail at scale.

## Common Pitfalls

### Pitfall 1: JWT Token Storage in Frontend
**What goes wrong:** Storing JWT in localStorage is vulnerable to XSS; storing only in cookies requires CSRF protection
**Why it happens:** Developers default to localStorage for simplicity
**How to avoid:** Use httpOnly cookie for refresh token; access token in memory (React state/Zustand); Axios interceptor handles refresh
**Warning signs:** Token visible in browser dev tools Application > Local Storage

### Pitfall 2: Casbin Policy Not Synced with DB
**What goes wrong:** Policies cached in memory; role changes don't take effect until restart
**Why it happens:** Default Casbin enforcer caches policies
**How to avoid:** Call `enforcer.LoadPolicy()` after any policy mutation; or use Watcher for automatic reload
**Warning signs:** Permission changes require server restart to take effect

### Pitfall 3: Audit Log Blocking Request
**What goes wrong:** Synchronous audit logging in middleware adds 50-200ms to every write request
**Why it happens:** DB write in the request path
**How to avoid:** Async audit logging (goroutine + channel); or batch insert every N seconds
**Warning signs:** Write API P99 latency > 500ms

### Pitfall 4: Go Version Mismatch
**What goes wrong:** CLAUDE.md requires Go 1.24+; installed version is 1.22.12
**Why it happens:** System Go installed via asdf is outdated
**How to avoid:** Install Go 1.24+ before starting Phase 1; update asdf Go plugin
**Warning signs:** Build errors on newer language features (e.g., range-over-func, improved iterators)

### Pitfall 5: MySQL Version Mismatch
**What goes wrong:** CLAUDE.md requires MySQL 8.0; local install is 5.7.42
**Why it happens:** System MySQL installed via Homebrew is old
**How to avoid:** Use Docker for MySQL 8.0 during development; or upgrade local MySQL
**Warning signs:** JSON column type issues, window function errors, charset problems

### Pitfall 6: TailwindCSS v4 + Ant Design Conflict
**What goes wrong:** TailwindCSS v4 has different preflight/reset; conflicts with Ant Design styles
**Why it happens:** Both inject CSS resets; Tailwind v4 changed from v3
**How to avoid:** Configure Tailwind to not apply preflight to `.ant-*` classes; or scope Tailwind utilities
**Warning signs:** Ant Design components render with wrong spacing, colors, or borders

## Code Examples

### Backend Main Entry Point
```go
// main.go
func main() {
    // Load config
    cfg := config.Load()

    // Init logger
    logger.Init(cfg.Log.Level)

    // Init database
    db := models.InitDB(cfg.Database)

    // Init Casbin
    enforcer := casbin_service.Init(db)

    // Init router
    r := routes.Setup(db, enforcer, cfg)

    r.Run(":" + cfg.Server.Port)
}
```

### Frontend Auth Store (Zustand)
```typescript
// stores/authStore.ts
interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshAccessToken: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  login: async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { user, token } = res.data.data;
    set({ user, accessToken: token, isAuthenticated: true });
  },
  logout: async () => {
    await api.post('/auth/logout');
    set({ user: null, accessToken: null, isAuthenticated: false });
  },
  refreshAccessToken: async () => {
    const res = await api.post('/auth/refresh');
    set({ accessToken: res.data.data.token });
  },
}));
```

### Frontend Protected Route
```typescript
// components/ProtectedRoute.tsx
export const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

// App.tsx
<BrowserRouter>
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
      <Route index element={<DashboardPage />} />
      {/* more routes */}
    </Route>
  </Routes>
</BrowserRouter>
```

### Frontend API Client with Token Refresh
```typescript
// api/client.ts
const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    if (error.response?.status === 401) {
      try {
        await useAuthStore.getState().refreshAccessToken();
        return api.request(error.config);
      } catch {
        useAuthStore.getState().logout();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Session-based auth (server-side) | JWT (stateless) | ~2015+ | No server session storage needed; scales horizontally |
| Gorilla WebSocket | coder/websocket (nhooyr) | 2023 (Gorilla archived) | Use coder/websocket for Phase 2 WebSocket needs |
| Redux + thunks | Zustand + TanStack Query | ~2023 | Less boilerplate; data fetching separated from state |
| TailwindCSS v3 | TailwindCSS v4 | 2025 | CSS-first config; `@tailwind` replaced by `@import "tailwindcss"` |
| Ant Design v4 | Ant Design v5/6 | 2022/2025 | CSS-in-JS, smaller bundle, no .less files |

**Deprecated/outdated:**
- gin-jwt v1 (appleboy/gin-jwt) -- use v2 (`github.com/appleboy/gin-jwt/v2`)
- Gorilla WebSocket -- archived; use coder/websocket
- TailwindCSS v3 config (`tailwind.config.js`) -- v4 uses CSS-first approach

## Open Questions

1. **Redis usage scope for Phase 1**
   - What we know: CLAUDE.md says "Redis cache on-demand, TBD"
   - What's unclear: Whether Redis is needed for Phase 1 (rate limiting? token blacklist? session cache?)
   - Recommendation: Phase 1 does NOT require Redis. JWT is stateless. Add Redis in Phase 2 for rate limiting and caching.

2. **Email service for password reset (AUTH-03)**
   - What we know: AUTH-03 requires password reset via email verification
   - What's unclear: Whether a real SMTP server is available, or should we stub it
   - Recommendation: Implement the password reset token flow; add a `EmailProvider` interface; v1 logs reset link to console (no real SMTP). Document this in code comments.

3. **Ant Design v5 vs v6**
   - What we know: npm shows antd 6.3.6 is latest; CLAUDE.md says v5.x
   - What's unclear: Whether v6 has breaking changes that affect our usage
   - Recommendation: Use antd v6 (latest stable). Verify no breaking changes for Layout/Sider/Menu/Table/Form components.

4. **TailwindCSS v4 + Ant Design coexistence**
   - What we know: Tailwind v4 changed from config-file to CSS-first approach
   - What's unclear: Whether Ant Design's CSS-in-JS conflicts with Tailwind v4's reset
   - Recommendation: Test with a small component first. If conflicts arise, use Tailwind's `important` option or scope utilities.

5. **Go 1.24+ requirement vs installed 1.22.12**
   - What we know: CLAUDE.md requires 1.24+; machine has 1.22.12
   - What's unclear: Whether any Phase 1 code uses Go 1.24+ specific features
   - Recommendation: Install Go 1.24+ via asdf before starting. If not possible, Gin v1.12.0 may require Go 1.22+ at minimum (verify).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Go | Backend | ✓ | 1.22.12 (needs upgrade to 1.24+) | Install via `asdf install golang 1.24.0` |
| Node.js | Frontend | ✓ | 25.8.1 | — |
| npm | Frontend | ✓ | 11.11.0 | — |
| MySQL | Database | ✓ | 5.7.42 (needs upgrade to 8.0) | Docker: `docker run -d mysql:8.0` |
| Docker | Dev environment | ✓ | 28.1.1 | — |
| Redis | Cache (optional) | ✗ | — | Not needed for Phase 1 |
| Git | Version control | ✓ | available | — |

**Missing dependencies with no fallback:**
- Go 1.24+ -- must be installed before backend work begins
- MySQL 8.0 -- must be available (Docker recommended) before DB schema work

**Missing dependencies with fallback:**
- Redis -- not needed for Phase 1 (JWT is stateless); can add in Phase 2

## Validation Architecture

Nyquist validation is **disabled** (`workflow.nyquist_validation: false` in config.json). This section is skipped.

## Sources

### Primary (HIGH confidence)
- Go module proxy (proxy.golang.org) -- verified Gin v1.12.0, gin-jwt/v2 v2.10.3, casbin/gorm-adapter/v3 v3.41.0, go-redis/v9 v9.18.0, viper v1.21.0, validator/v10 v10.30.2
- npm registry -- verified react 19.2.5, vite 8.0.9, tailwindcss 4.2.3, antd 6.3.6, react-router 7.14.1, @tanstack/react-query 5.99.2, zustand 5.0.12
- CLAUDE.md -- project constraints, architecture rules, code conventions

### Secondary (MEDIUM confidence)
- .planning/research/ARCHITECTURE.md -- hub-and-spoke architecture, data flow patterns
- .planning/research/STACK.md -- library selections and rationale
- .planning/research/PITFALLS.md -- critical pitfalls for Phase 1
- .planning/research/FEATURES.md -- feature prioritization and dependencies

### Tertiary (LOW confidence)
- Training data on gin-jwt configuration patterns -- needs verification against v2.10.3 docs
- Training data on Casbin RBAC model setup -- needs verification against v2 API
- Training data on TailwindCSS v4 + Ant Design compatibility -- not yet verified

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH -- versions verified against npm registry and Go proxy
- Architecture: MEDIUM -- based on prior research + standard Go/React patterns
- Pitfalls: MEDIUM -- prior research identified Phase 1 risks; Go/MySQL version gaps confirmed
- Auth/RBAC patterns: MEDIUM -- based on training data; gin-jwt and Casbin APIs need final verification during implementation

**Research date:** 2026-04-21
**Valid until:** 2026-05-21 (30 days -- stable stack; TailwindCSS v4 and Ant Design v6 may have rapid updates)
