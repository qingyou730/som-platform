---
wave: 4
depends_on: [3]
requirements: [CRED-01, CRED-02, CRED-03, CRED-04, HOST-01, HOST-02, HOST-03, HOST-04, SCRIPT-01, SCRIPT-02, SCRIPT-03]
files_modified: [controllers/credential_ctrl.go, controllers/host_ctrl.go, controllers/script_ctrl.go, routes/credentials.go, routes/hosts.go, routes/scripts.go, routes/router.go, config/config.go]
autonomous: true
---

# Wave 4: Controllers + Routes

## Overview

Implement HTTP controllers and route registration for credentials, hosts, and scripts. All endpoints follow the established API response format `{code, message, data}` and require JWT authentication.

## Decisions from UI-SPEC

- Credential API never exposes `password_encrypted` or `private_key_encrypted` fields
- Script `content` visible only in GET /scripts/:id response
- Host `default_credential_id` exposed as `defaultCredId` (ID only, not full object)
- Validation errors return 400 with field-level error details

---

## Task 1: Add SSH and Security Config

### Action

Modify `config/config.go` to add SSH and security configuration:

```go
type Config struct {
    Server     ServerConfig              `mapstructure:"server"`
    Database   DatabaseConfig            `mapstructure:"database"`
    JWT        JWTConfig                `mapstructure:"jwt"`
    Log        LogConfig                `mapstructure:"log"`
    Prometheus map[string]PrometheusEnv  `mapstructure:"prometheus"`
    SSH        SSHConfig                `mapstructure:"ssh"`
    Security   SecurityConfig           `mapstructure:"security"`
}

type SSHConfig struct {
    MaxConcurrency int `mapstructure:"maxConcurrency"` // default: 5
    Timeout        int `mapstructure:"timeout"`        // seconds, default: 30
}

type SecurityConfig struct {
    AESKey string `mapstructure:"aesKey"`
}
```

### read_first

- `config/config.go` — Existing configuration structure

### acceptance_criteria

- [ ] `grep -n "SSHConfig struct" config/config.go` confirms SSH config type
- [ ] `grep -n "SecurityConfig struct" config/config.go` confirms security config type
- [ ] `grep -n "MaxConcurrency" config/config.go` confirms field
- [ ] `grep -n "AESKey" config/config.go` confirms field

---

## Task 2: Create Credential Controller

### Action

Create `controllers/credential_ctrl.go`:

```go
package controllers

import (
    "net/http"
    "strconv"

    "som-platform/models"
    "som-platform/services"
    "som-platform/pkg/response"

    "github.com/gin-gonic/gin"
)

// CredentialController handles credential HTTP requests
type CredentialController struct {
    svc *services.CredentialService
}

func NewCredentialController(svc *services.CredentialService) *CredentialController {
    return &CredentialController{svc: svc}
}

// CreateCredentialRequest is the request body for creating a credential
type CreateCredentialRequest struct {
    Name       string `json:"name" binding:"required,min=1,max=64"`
    Type       string `json:"type" binding:"required,oneof=password private_key"`
    Username   string `json:"username" binding:"required,min=1,max=100"`
    Password   string `json:"password"` // Required if type=password
    PrivateKey string `json:"privateKey"` // Required if type=private_key
}

// ListCredentials handles GET /api/v1/credentials
func (c *CredentialController) ListCredentials(ctx *gin.Context) {
    page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))

    if page < 1 {
        page = 1
    }
    if pageSize < 1 || pageSize > 100 {
        pageSize = 20
    }

    creds, total, err := c.svc.ListCredentials(page, pageSize)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to list credentials")
        return
    }

    // Convert to response format (no Secret)
    items := make([]models.CredentialResponse, len(creds))
    for i, cred := range creds {
        items[i] = cred.ToResponse()
    }

    response.Success(ctx, gin.H{
        "items":    items,
        "total":    total,
        "page":     page,
        "pageSize": pageSize,
    })
}

// GetCredential handles GET /api/v1/credentials/:id
func (c *CredentialController) GetCredential(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid credential ID")
        return
    }

    cred, err := c.svc.GetCredential(uint(id))
    if err != nil {
        response.Error(ctx, http.StatusNotFound, "Credential not found")
        return
    }

    response.Success(ctx, cred.ToResponse())
}

// CreateCredential handles POST /api/v1/credentials
func (c *CredentialController) CreateCredential(ctx *gin.Context) {
    var req CreateCredentialRequest
    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request: "+err.Error())
        return
    }

    // Validate name format (alphanumeric, dash, underscore only)
    for _, ch := range req.Name {
        if !((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch == '-' || ch == '_') {
            response.Error(ctx, http.StatusBadRequest, "Invalid name: only alphanumeric, dash, and underscore allowed")
            return
        }
    }

    var cred *models.Credential
    var err error

    switch req.Type {
    case "password":
        if req.Password == "" {
            response.Error(ctx, http.StatusBadRequest, "Password is required for password-type credentials")
            return
        }
        cred, err = c.svc.CreatePasswordCredential(req.Name, req.Username, req.Password)

    case "private_key":
        if req.PrivateKey == "" {
            response.Error(ctx, http.StatusBadRequest, "Private key is required for private_key-type credentials")
            return
        }
        if len(req.PrivateKey) < 50 || req.PrivateKey[:50] != "-----BEGIN" {
            response.Error(ctx, http.StatusBadRequest, "Invalid private key format: must begin with -----BEGIN")
            return
        }
        cred, err = c.svc.CreatePrivateKeyCredential(req.Name, req.Username, req.PrivateKey)

    default:
        response.Error(ctx, http.StatusBadRequest, "Invalid credential type")
        return
    }

    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to create credential")
        return
    }

    response.Success(ctx, cred.ToResponse())
}

// UpdateCredential handles PUT /api/v1/credentials/:id
func (c *CredentialController) UpdateCredential(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid credential ID")
        return
    }

    var req struct {
        Name       string `json:"name"`
        Username   string `json:"username"`
        Password   string `json:"password"`   // For password-type
        PrivateKey string `json:"privateKey"` // For private_key-type
    }

    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request")
        return
    }

    cred, err := c.svc.GetCredential(uint(id))
    if err != nil {
        response.Error(ctx, http.StatusNotFound, "Credential not found")
        return
    }

    // Update name/username if provided
    if req.Name != "" {
        updates := map[string]interface{}{"name": req.Name}
        if req.Username != "" {
            updates["username"] = req.Username
        }
        if err := c.svc.UpdateCredentialFields(uint(id), updates); err != nil {
            response.Error(ctx, http.StatusInternalServerError, "Failed to update credential")
            return
        }
    } else if req.Username != "" {
        updates := map[string]interface{}{"username": req.Username}
        if err := c.svc.UpdateCredentialFields(uint(id), updates); err != nil {
            response.Error(ctx, http.StatusInternalServerError, "Failed to update credential")
            return
        }
    }

    // Update secret if provided
    switch cred.Type {
    case models.CredentialTypePassword:
        if req.Password != "" {
            if err := c.svc.UpdateCredentialPassword(uint(id), req.Password); err != nil {
                response.Error(ctx, http.StatusInternalServerError, "Failed to update password")
                return
            }
        }
    case models.CredentialTypePrivateKey:
        if req.PrivateKey != "" {
            if err := c.svc.UpdateCredentialPrivateKey(uint(id), req.PrivateKey); err != nil {
                response.Error(ctx, http.StatusInternalServerError, "Failed to update private key")
                return
            }
        }
    }

    response.Success(ctx, nil)
}

// DeleteCredential handles DELETE /api/v1/credentials/:id
func (c *CredentialController) DeleteCredential(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid credential ID")
        return
    }

    if err := c.svc.DeleteCredential(uint(id)); err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to delete credential")
        return
    }

    response.Success(ctx, nil)
}
```

### read_first

- `controllers/asset_controller.go` — Controller pattern reference
- `03-UI-SPEC.md` — API contracts and validation rules (Section Credential Form)
- `services/credential_svc.go` — Service layer

### acceptance_criteria

- [ ] `grep -n "func NewCredentialController" controllers/credential_ctrl.go` confirms constructor
- [ ] `grep -n "func.*ListCredentials" controllers/credential_ctrl.go` confirms list handler
- [ ] `grep -n "func.*GetCredential" controllers/credential_ctrl.go` confirms get handler
- [ ] `grep -n "func.*CreateCredential" controllers/credential_ctrl.go` confirms create handler
- [ ] `grep -n "func.*UpdateCredential" controllers/credential_ctrl.go` confirms update handler
- [ ] `grep -n "func.*DeleteCredential" controllers/credential_ctrl.go` confirms delete handler
- [ ] `grep -n "response.Success" controllers/credential_ctrl.go` confirms response usage
- [ ] `grep -n "response.Error" controllers/credential_ctrl.go` confirms error response usage
- [ ] `grep -n 'json:"-"' controllers/credential_ctrl.go` NOT present (no sensitive fields in request)

---

## Task 3: Create Host Controller

### Action

Create `controllers/host_ctrl.go`:

```go
package controllers

import (
    "net/http"
    "strconv"
    "strings"

    "som-platform/services"
    "som-platform/pkg/response"

    "github.com/gin-gonic/gin"
)

// HostController handles host HTTP requests
type HostController struct {
    svc *services.HostService
}

func NewHostController(svc *services.HostService) *HostController {
    return &HostController{svc: svc}
}

// CreateHostRequest is the request body for creating a host
type CreateHostRequest struct {
    Name              string   `json:"name" binding:"required,min=1,max=64"`
    Hostname          string   `json:"hostname" binding:"required"` // IP or DNS
    Port              int      `json:"port"`                       // default 22
    Tags              []string `json:"tags"`                      // max 10
    DefaultCredID     *uint    `json:"defaultCredId"`
}

// ListHosts handles GET /api/v1/hosts
func (c *HostController) ListHosts(ctx *gin.Context) {
    page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
    tagsParam := ctx.Query("tags") // comma-separated

    if page < 1 {
        page = 1
    }
    if pageSize < 1 || pageSize > 100 {
        pageSize = 20
    }

    var tags []string
    if tagsParam != "" {
        for _, t := range splitAndTrim(tagsParam, ",") {
            if t != "" {
                tags = append(tags, t)
            }
        }
    }

    hosts, total, err := c.svc.ListHosts(page, pageSize, tags)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to list hosts")
        return
    }

    items := make([]interface{}, len(hosts))
    for i, h := range hosts {
        items[i] = h.ToResponse()
    }

    response.Success(ctx, gin.H{
        "items":    items,
        "total":    total,
        "page":     page,
        "pageSize": pageSize,
    })
}

// GetHost handles GET /api/v1/hosts/:id
func (c *HostController) GetHost(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
        return
    }

    host, err := c.svc.GetHost(uint(id))
    if err != nil {
        response.Error(ctx, http.StatusNotFound, "Host not found")
        return
    }

    response.Success(ctx, host.ToResponse())
}

// CreateHost handles POST /api/v1/hosts
func (c *HostController) CreateHost(ctx *gin.Context) {
    var req CreateHostRequest
    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request: "+err.Error())
        return
    }

    // Default port to 22 if not specified
    port := req.Port
    if port == 0 {
        port = 22
    }

    // Validate port range
    if port < 1 || port > 65535 {
        response.Error(ctx, http.StatusBadRequest, "Port must be between 1 and 65535")
        return
    }

    // Limit tags to 10
    if len(req.Tags) > 10 {
        response.Error(ctx, http.StatusBadRequest, "Maximum 10 tags allowed")
        return
    }

    host, err := c.svc.CreateHost(req.Name, req.Hostname, port, req.Tags, req.DefaultCredID)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to create host")
        return
    }

    response.Success(ctx, host.ToResponse())
}

// UpdateHost handles PUT /api/v1/hosts/:id
func (c *HostController) UpdateHost(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
        return
    }

    var updates map[string]interface{}
    if err := ctx.ShouldBindJSON(&updates); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request")
        return
    }

    // Validate port if present
    if port, ok := updates["port"].(float64); ok {
        if port < 1 || port > 65535 {
            response.Error(ctx, http.StatusBadRequest, "Port must be between 1 and 65535")
            return
        }
        updates["port"] = int(port)
    }

    // Validate tags count if present
    if tags, ok := updates["tags"].([]interface{}); ok {
        if len(tags) > 10 {
            response.Error(ctx, http.StatusBadRequest, "Maximum 10 tags allowed")
            return
        }
    }

    if err := c.svc.UpdateHost(uint(id), updates); err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to update host")
        return
    }

    response.Success(ctx, nil)
}

// DeleteHost handles DELETE /api/v1/hosts/:id
func (c *HostController) DeleteHost(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
        return
    }

    if err := c.svc.DeleteHost(uint(id)); err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to delete host")
        return
    }

    response.Success(ctx, nil)
}

// TestHostConnection handles POST /api/v1/hosts/:id/test
func (c *HostController) TestHostConnection(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid host ID")
        return
    }

    result, err := c.svc.TestHostConnection(uint(id))
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to test connection")
        return
    }

    response.Success(ctx, result)
}

// BatchTestHosts handles POST /api/v1/hosts/batch-test
func (c *HostController) BatchTestHosts(ctx *gin.Context) {
    var req struct {
        HostIDs []uint `json:"hostIds" binding:"required"`
    }

    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request: hostIds required")
        return
    }

    if len(req.HostIDs) == 0 {
        response.Error(ctx, http.StatusBadRequest, "At least one host ID required")
        return
    }

    // Limit batch size
    if len(req.HostIDs) > 100 {
        response.Error(ctx, http.StatusBadRequest, "Maximum 100 hosts per batch test")
        return
    }

    results := c.svc.BatchTestHosts(req.HostIDs)

    response.Success(ctx, gin.H{
        "results": results,
    })
}

// splitAndTrim splits a string by separator and trims whitespace from each part
func splitAndTrim(s, sep string) []string {
    parts := strings.Split(s, sep)
    for i, p := range parts {
        parts[i] = strings.TrimSpace(p)
    }
    return parts
}
```

### read_first

- `controllers/asset_controller.go` — Controller pattern reference
- `03-UI-SPEC.md` — API contracts (Section Host Form)
- `services/host_svc.go` — Service layer

### acceptance_criteria

- [ ] `grep -n "func NewHostController" controllers/host_ctrl.go` confirms constructor
- [ ] `grep -n "func.*ListHosts" controllers/host_ctrl.go` confirms list handler
- [ ] `grep -n "func.*TestHostConnection" controllers/host_ctrl.go` confirms test handler
- [ ] `grep -n "func.*BatchTestHosts" controllers/host_ctrl.go` confirms batch test handler
- [ ] `grep -n "port.*65535" controllers/host_ctrl.go` confirms port validation
- [ ] `grep -n "tags.*10" controllers/host_ctrl.go` confirms tag limit

---

## Task 4: Create Script Controller

### Action

Create `controllers/script_ctrl.go`:

```go
package controllers

import (
    "net/http"
    "strconv"

    "som-platform/models"
    "som-platform/services"
    "som-platform/pkg/response"

    "github.com/gin-gonic/gin"
)

// ScriptController handles script HTTP requests
type ScriptController struct {
    svc *services.ScriptService
}

func NewScriptController(svc *services.ScriptService) *ScriptController {
    return &ScriptController{svc: svc}
}

// CreateScriptRequest is the request body for creating a script
type CreateScriptRequest struct {
    Name        string `json:"name" binding:"required,min=1,max=64"`
    Description string `json:"description"` // max 256 chars
    Interpreter string `json:"interpreter" binding:"required,oneof=bash sh python3"`
    Content     string `json:"content" binding:"required"`
}

// ListScripts handles GET /api/v1/scripts
func (c *ScriptController) ListScripts(ctx *gin.Context) {
    page, _ := strconv.Atoi(ctx.DefaultQuery("page", "1"))
    pageSize, _ := strconv.Atoi(ctx.DefaultQuery("pageSize", "20"))
    interpreter := ctx.Query("interpreter")

    if page < 1 {
        page = 1
    }
    if pageSize < 1 || pageSize > 100 {
        pageSize = 20
    }

    scripts, total, err := c.svc.ListScripts(page, pageSize, interpreter)
    if err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to list scripts")
        return
    }

    items := make([]models.ScriptResponse, len(scripts))
    for i, s := range scripts {
        items[i] = s.ToResponse()
    }

    response.Success(ctx, gin.H{
        "items":    items,
        "total":    total,
        "page":     page,
        "pageSize": pageSize,
    })
}

// GetScript handles GET /api/v1/scripts/:id
func (c *ScriptController) GetScript(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid script ID")
        return
    }

    script, err := c.svc.GetScript(uint(id))
    if err != nil {
        response.Error(ctx, http.StatusNotFound, "Script not found")
        return
    }

    // Return full response with content
    response.Success(ctx, gin.H{
        "id":          script.ID,
        "name":        script.Name,
        "description": script.Description,
        "interpreter": script.Interpreter,
        "content":     script.Content,
        "size":        script.Size,
        "createdAt":   script.CreatedAt,
        "updatedAt":   script.UpdatedAt,
    })
}

// CreateScript handles POST /api/v1/scripts
func (c *ScriptController) CreateScript(ctx *gin.Context) {
    var req CreateScriptRequest
    if err := ctx.ShouldBindJSON(&req); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request: "+err.Error())
        return
    }

    // Validate description length
    if len(req.Description) > 256 {
        response.Error(ctx, http.StatusBadRequest, "Description must be 256 characters or less")
        return
    }

    script, err := c.svc.CreateScript(req.Name, req.Description, req.Interpreter, req.Content)
    if err != nil {
        // Check for size limit error
        if err.Error() == "script size exceeds 64KB limit" {
            response.Error(ctx, http.StatusRequestEntityTooLarge, "Script size exceeds 64KB limit")
            return
        }
        if err.Error() == "invalid interpreter: must be one of bash, sh, python3" {
            response.Error(ctx, http.StatusBadRequest, err.Error())
            return
        }
        response.Error(ctx, http.StatusInternalServerError, "Failed to create script")
        return
    }

    response.Success(ctx, script.ToResponse())
}

// UpdateScript handles PUT /api/v1/scripts/:id
func (c *ScriptController) UpdateScript(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid script ID")
        return
    }

    var updates map[string]interface{}
    if err := ctx.ShouldBindJSON(&updates); err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid request")
        return
    }

    // Validate description length if present
    if desc, ok := updates["description"].(string); ok {
        if len(desc) > 256 {
            response.Error(ctx, http.StatusBadRequest, "Description must be 256 characters or less")
            return
        }
    }

    // Validate interpreter if present
    if interp, ok := updates["interpreter"].(string); ok {
        if !models.ValidateInterpreter(interp) {
            response.Error(ctx, http.StatusBadRequest, "Invalid interpreter: must be one of bash, sh, python3")
            return
        }
    }

    if err := c.svc.UpdateScript(uint(id), updates); err != nil {
        if err.Error() == "script size exceeds 64KB limit" {
            response.Error(ctx, http.StatusRequestEntityTooLarge, err.Error())
            return
        }
        response.Error(ctx, http.StatusInternalServerError, "Failed to update script")
        return
    }

    response.Success(ctx, nil)
}

// DeleteScript handles DELETE /api/v1/scripts/:id
func (c *ScriptController) DeleteScript(ctx *gin.Context) {
    id, err := strconv.ParseUint(ctx.Param("id"), 10, 64)
    if err != nil {
        response.Error(ctx, http.StatusBadRequest, "Invalid script ID")
        return
    }

    if err := c.svc.DeleteScript(uint(id)); err != nil {
        response.Error(ctx, http.StatusInternalServerError, "Failed to delete script")
        return
    }

    response.Success(ctx, nil)
}
```

### read_first

- `controllers/asset_controller.go` — Controller pattern reference
- `03-UI-SPEC.md` — API contracts (Section Script Form)
- `services/script_svc.go` — Service layer

### acceptance_criteria

- [ ] `grep -n "func NewScriptController" controllers/script_ctrl.go` confirms constructor
- [ ] `grep -n "func.*ListScripts" controllers/script_ctrl.go` confirms list handler
- [ ] `grep -n "func.*GetScript" controllers/script_ctrl.go` confirms get handler (includes content)
- [ ] `grep -n "func.*CreateScript" controllers/script_ctrl.go` confirms create handler
- [ ] `grep -n "func.*UpdateScript" controllers/script_ctrl.go` confirms update handler
- [ ] `grep -n "func.*DeleteScript" controllers/script_ctrl.go` confirms delete handler
- [ ] `grep -n "64KB" controllers/script_ctrl.go` confirms size limit handling
- [ ] `grep -n "RequestEntityTooLarge" controllers/script_ctrl.go` confirms 413 status

---

## Task 5: Create Credential Routes

### Action

Create `routes/credentials.go`:

```go
package routes

import (
    "som-platform/controllers"

    jwt "github.com/appleboy/gin-jwt/v2"
    "github.com/gin-gonic/gin"
    "gorm.io/gorm"
)

func RegisterCredentialRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, credSvc *controllers.CredentialController) {
    creds := rg.Group("/credentials")
    creds.Use(jwtMW.MiddlewareFunc())
    {
        creds.GET("", credSvc.ListCredentials)
        creds.GET("/:id", credSvc.GetCredential)
        creds.POST("", credSvc.CreateCredential)
        creds.PUT("/:id", credSvc.UpdateCredential)
        creds.DELETE("/:id", credSvc.DeleteCredential)
    }
}
```

### read_first

- `routes/assets.go` — Route registration pattern reference
- `controllers/credential_ctrl.go` (this wave)

### acceptance_criteria

- [ ] `grep -n "func RegisterCredentialRoutes" routes/credentials.go` confirms function
- [ ] `grep -n "credSvc" routes/credentials.go` confirms controller usage
- [ ] `grep -n "jwtMW.MiddlewareFunc" routes/credentials.go` confirms JWT middleware

---

## Task 6: Create Host Routes

### Action

Create `routes/hosts.go`:

```go
package routes

import (
    "som-platform/controllers"

    jwt "github.com/appleboy/gin-jwt/v2"
    "github.com/gin-gonic/gin"
    "gorm.io/gorm"
)

func RegisterHostRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, hostSvc *controllers.HostController) {
    hosts := rg.Group("/hosts")
    hosts.Use(jwtMW.MiddlewareFunc())
    {
        hosts.GET("", hostSvc.ListHosts)
        hosts.GET("/:id", hostSvc.GetHost)
        hosts.POST("", hostSvc.CreateHost)
        hosts.PUT("/:id", hostSvc.UpdateHost)
        hosts.DELETE("/:id", hostSvc.DeleteHost)
        hosts.POST("/:id/test", hostSvc.TestHostConnection)
        hosts.POST("/batch-test", hostSvc.BatchTestHosts)
    }
}
```

### read_first

- `routes/assets.go` — Route registration pattern reference
- `controllers/host_ctrl.go` (this wave)

### acceptance_criteria

- [ ] `grep -n "func RegisterHostRoutes" routes/hosts.go` confirms function
- [ ] `grep -n "batch-test" routes/hosts.go` confirms batch test endpoint
- [ ] `grep -n "/:id/test" routes/hosts.go` confirms single test endpoint

---

## Task 7: Create Script Routes

### Action

Create `routes/scripts.go`:

```go
package routes

import (
    "som-platform/controllers"

    jwt "github.com/appleboy/gin-jwt/v2"
    "github.com/gin-gonic/gin"
    "gorm.io/gorm"
)

func RegisterScriptRoutes(rg *gin.RouterGroup, db *gorm.DB, jwtMW *jwt.GinJWTMiddleware, scriptCtrl *controllers.ScriptController) {
    scripts := rg.Group("/scripts")
    scripts.Use(jwtMW.MiddlewareFunc())
    {
        scripts.GET("", scriptCtrl.ListScripts)
        scripts.GET("/:id", scriptCtrl.GetScript)
        scripts.POST("", scriptCtrl.CreateScript)
        scripts.PUT("/:id", scriptCtrl.UpdateScript)
        scripts.DELETE("/:id", scriptCtrl.DeleteScript)
    }
}
```

### read_first

- `routes/assets.go` — Route registration pattern reference
- `controllers/script_ctrl.go` (this wave)

### acceptance_criteria

- [ ] `grep -n "func RegisterScriptRoutes" routes/scripts.go` confirms function
- [ ] `grep -n "scriptCtrl" routes/scripts.go` confirms controller usage

---

## Task 8: Update Router to Register New Routes

### Action

Modify `routes/router.go` to register new route groups:

```go
// In the RegisterRoutes function, add:
// (assuming existing setup similar to):
//   RegisterAssetRoutes(...)
//   RegisterCredentialRoutes(...)
//   RegisterHostRoutes(...)
//   RegisterScriptRoutes(...)
```

### read_first

- `routes/router.go` — Existing router setup

### acceptance_criteria

- [ ] `grep -n "RegisterCredentialRoutes" routes/router.go` confirms call added
- [ ] `grep -n "RegisterHostRoutes" routes/router.go` confirms call added
- [ ] `grep -n "RegisterScriptRoutes" routes/router.go` confirms call added

---

## Wave 4 Deliverables

| File | Status |
|------|--------|
| `controllers/credential_ctrl.go` | Created with CRUD handlers |
| `controllers/host_ctrl.go` | Created with CRUD + test handlers |
| `controllers/script_ctrl.go` | Created with CRUD handlers |
| `routes/credentials.go` | Created |
| `routes/hosts.go` | Created |
| `routes/scripts.go` | Created |
| `routes/router.go` | Modified to register new routes |
| `config/config.go` | Modified to add SSH and security config |

---

## API Endpoints Summary

### Credentials (`/api/v1/credentials`)
| Method | Endpoint | Handler |
|--------|----------|---------|
| GET | / | ListCredentials |
| GET | /:id | GetCredential |
| POST | / | CreateCredential |
| PUT | /:id | UpdateCredential |
| DELETE | /:id | DeleteCredential |

### Hosts (`/api/v1/hosts`)
| Method | Endpoint | Handler |
|--------|----------|---------|
| GET | / | ListHosts |
| GET | /:id | GetHost |
| POST | / | CreateHost |
| PUT | /:id | UpdateHost |
| DELETE | /:id | DeleteHost |
| POST | /:id/test | TestHostConnection |
| POST | /batch-test | BatchTestHosts |

### Scripts (`/api/v1/scripts`)
| Method | Endpoint | Handler |
|--------|----------|---------|
| GET | / | ListScripts |
| GET | /:id | GetScript |
| POST | / | CreateScript |
| PUT | /:id | UpdateScript |
| DELETE | /:id | DeleteScript |

---

## Notes

- All routes require JWT authentication via `jwtMW.MiddlewareFunc()`
- All responses use `{code, message, data}` format via `pkg/response`
- Credential Secret fields are never exposed via API (handled at service layer)
- Script content is only returned in GET /scripts/:id response
- Batch test endpoint returns 202 Accepted (async behavior expected in future)
- Port validation: 1-65535
- Tag limit: 10 per host
- Script size limit: 64KB, returns 413 if exceeded

---

*Wave 4 plan created: 2026-04-22*
