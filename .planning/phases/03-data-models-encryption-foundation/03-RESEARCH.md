# Phase 3 Research: Data Models & Encryption Foundation

**Phase:** 03
**Generated:** 2026-04-22
**Status:** Complete

---

## 1. Go AES-256-GCM Implementation

### Key Findings

**Package:** `crypto/aes` + `crypto/cipher` (标准库，无需额外依赖)

**核心概念:**
- AES-256 需要 32 字节密钥
- GCM 模式提供认证加密（加密 + 完整性校验）
- Nonce（IV）必须唯一，每次加密随机生成，12 字节长度
- 加密结果 = nonce + ciphertext + tag（tag 16 字节）

**实现模式:**
```go
// 加密
func Encrypt(plaintext []byte, key []byte) ([]byte, error) {
    block, err := aes.NewCipher(key)
    if err != nil {
        return nil, err
    }
    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return nil, err
    }
    nonce := make([]byte, gcm.NonceSize())
    if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
        return nil, err
    }
    // nonce 前置到密文前，接收方容易解析
    return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

// 解密
func Decrypt(ciphertext []byte, key []byte) ([]byte, error) {
    block, err := aes.NewCipher(key)
    if err != nil {
        return nil, err
    }
    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return nil, err
    }
    nonceSize := gcm.NonceSize()
    if len(ciphertext) < nonceSize {
        return nil, errors.New("ciphertext too short")
    }
    nonce, ciphertext := ciphertext[:nonceSize], ciphertext[nonceSize:]
    return gcm.Open(nil, nonce, ciphertext, nil)
}
```

**密钥格式决策 (D-01):**
- 环境变量 `AES_KEY` 提供
- 支持 hex 编码（`encoding/hex.DecodeString`）或 base64（`encoding/base64.StdEncoding.DecodeString`）
- 建议 hex 编码：可直接目视验证长度，不依赖 padding

**错误处理:**
- 解密失败返回明确错误（用于区分"密钥错误"vs"数据损坏"）
- Decrypt 失败可能是密文被篡改或密钥不匹配

---

## 2. GORM Model Patterns for Phase 3

### Many-to-Many Relationship: Host ↔ Credential

**设计决策:**
- D-03: 凭证可被多个主机共享
- D-04: 主机关联多个凭证（含 priority 字段）

**实现方案:**
```go
// host_credential 连接表（包含 priority）
type HostCredential struct {
    HostID       uint `gorm:"primaryKey"`
    CredentialID uint `gorm:"primaryKey"`
    Priority     int  `gorm:"default:0"` // 数值越小优先级越高
}

// Credential 模型
type Credential struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Name      string         `gorm:"type:varchar(100);not null" json:"name"`
    Type      string         `gorm:"type:enum('password','private_key');not null" json:"type"`
    Username  string         `gorm:"type:varchar(100);not null" json:"username"`
    Secret    string         `gorm:"type:text;not null" json:"-"` // 加密后存储，永不暴露
    Hosts     []Host         `gorm:"many2many:host_credentials" json:"hosts,omitempty"`
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
    DeletedAt gorm.DeletedAt `gorm:"index" json:"-"`
}

// Host 模型
type Host struct {
    ID            uint            `gorm:"primaryKey" json:"id"`
    Name          string          `gorm:"type:varchar(100);not null" json:"name"`
    Hostname      string          `gorm:"type:varchar(255);not null;index" json:"hostname"`
    Port          int             `gorm:"default:22" json:"port"`
    Tags          StringArray     `gorm:"type:json" json:"tags"`
    Credentials   []Credential    `gorm:"many2many:host_credentials;JoinForeignKey:HostID;JoinReferences:CredentialID" json:"credentials,omitempty"`
    DefaultCredID *uint           `json:"defaultCredId"`
    CreatedAt     time.Time       `json:"createdAt"`
    UpdatedAt     time.Time       `json:"updatedAt"`
    DeletedAt     gorm.DeletedAt  `gorm:"index" json:"-"`
}
```

**GORM Join Table 自定义:**
```go
// 自定义连接表
type HostCredential struct {
    HostID       uint `gorm:"primaryKey"`
    CredentialID uint `gorm:"primaryKey"`
    Priority     int  `gorm:"default:0"`
}

func (HostCredential) TableName() string {
    return "host_credentials"
}
```

### Soft Deletes
- 所有模型统一使用 `gorm.DeletedAt` 实现软删除
- 已见 User/Alert/Server 等模型使用相同模式

### JSON Field: Tags
- 已有 `StringArray` 类型（alert.go），可直接复用
- 扫描和序列化逻辑已实现

### 索引设计
- `hosts.hostname` — 查询/筛选
- `credentials.name` — 凭证名称搜索
- `host_credentials(host_id, credential_id)` — 联合唯一索引
- `hosts.deleted_at` — 软删除查询优化

---

## 3. SSH Connection Testing

### Library: golang.org/x/crypto/ssh

**已间接引入:** `go.mod` 已有 `golang.org/x/crypto v0.50.0`

### Authentication Methods

**密码认证:**
```go
config := &ssh.ClientConfig{
    User: username,
    Auth: []ssh.AuthMethod{
        ssh.Password(password),
    },
    HostKeyCallback: ssh.InsecureIgnoreHostKey(),
    Timeout: 30 * time.Second,
}
```

**私钥认证:**
```go
signer, err := ssh.ParsePrivateKey([]byte(privateKeyContent))
if err != nil {
    return err
}
config := &ssh.ClientConfig{
    User: username,
    Auth: []ssh.AuthMethod{
        ssh.PublicKeys(signer),
    },
    HostKeyCallback: ssh.InsecureIgnoreHostKey(),
    Timeout: 30 * time.Second,
}
```

### 连接测试函数签名
```go
func TestSSHConnection(hostname string, port int, username, authMethod SSHAuthMethod, timeout time.Duration) (bool, error)

type SSHAuthMethod interface {
    Auth() []ssh.AuthMethod
}

type PasswordAuth struct{ Password string }
type PrivateKeyAuth struct{ PrivateKey string }
```

### 超时控制 (D-05)
- 默认 30 秒
- 使用 `ssh.ClientConfig.Timeout` 设置
- 避免使用 `context.WithTimeout`，SSH 库直接支持 timeout

### 批量并发控制 (D-06)
- 配置项: `config.yaml` → `ssh.maxConcurrency` (默认 5)
- 使用 `errgroup` 或 `sync.WaitGroup` 控制并发数
- 建议结构:
```go
type SSHTestResult struct {
    HostID uint
    Success bool
    Error string
}

func BatchTestHosts(hosts []Host, cred *Credential, concurrency int) []SSHTestResult
```

---

## 4. Script Storage

### Field Type: TEXT vs LONGTEXT

| 类型 | 容量 | 推荐场景 |
|------|------|---------|
| TEXT | 64KB | 限制 64KB 时使用，强制校验 |
| MEDIUMTEXT | 16MB | 不限制大小时使用 |
| LONGTEXT | 4GB | 超大脚本（不推荐） |

**决策:** 使用 `TEXT` + 应用层 64KB 校验（D-08）

### GORM 定义
```go
type Script struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"type:varchar(100);not null" json:"name"`
    Description string         `gorm:"type:text" json:"description"`
    Interpreter string         `gorm:"type:varchar(20);not null" json:"interpreter"`
    Content     string         `gorm:"type:text;not null" json:"content"`
    Size        int64          `json:"size"` // 字节数，用于校验
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
    DeletedAt   gorm.DeletedAt `gorm:"index" json:"-"`
}
```

### 解释器白名单校验 (D-09)
```go
var allowedInterpreters = map[string]bool{
    "bash":     true,
    "sh":       true,
    "python3":  true,
}

func ValidateInterpreter(interpreter string) bool {
    return allowedInterpreters[interpreter]
}
```

### 大小校验
```go
const maxScriptSize = 64 * 1024 // 64KB

func (s *Script) ValidateSize() error {
    if s.Size > maxScriptSize {
        return fmt.Errorf("script size exceeds limit: %d > %d bytes", s.Size, maxScriptSize)
    }
    return nil
}
```

---

## 5. API Design

### Endpoint Patterns (遵循现有路由约定)

**凭证 CRUD:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/credentials` | 列表（分页，type 筛选） |
| GET | `/api/v1/credentials/:id` | 详情（不含 secret） |
| POST | `/api/v1/credentials` | 创建 |
| PUT | `/api/v1/credentials/:id` | 更新 |
| DELETE | `/api/v1/credentials/:id` | 删除（软删除） |

**主机 CRUD:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/hosts` | 列表（分页，tags 筛选） |
| GET | `/api/v1/hosts/:id` | 详情 |
| POST | `/api/v1/hosts` | 创建 |
| PUT | `/api/v1/hosts/:id` | 更新 |
| DELETE | `/api/v1/hosts/:id` | 删除 |

**主机-凭证关联:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/hosts/:id/credentials` | 关联凭证 |
| DELETE | `/api/v1/hosts/:id/credentials/:credId` | 解除关联 |
| PUT | `/api/v1/hosts/:id/credentials/:credId/priority` | 更新优先级 |

**连接测试:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/hosts/:id/test` | 单台测试（同步，30s 超时） |
| POST | `/api/v1/hosts/test-batch` | 批量测试（异步，返回 task_id） |

**脚本 CRUD:**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/scripts` | 列表（分页，interpreter 筛选） |
| GET | `/api/v1/scripts/:id` | 详情 |
| POST | `/api/v1/scripts` | 创建 |
| PUT | `/api/v1/scripts/:id` | 更新 |
| DELETE | `/api/v1/scripts/:id` | 删除 |

### Response Format
统一使用 `pkg/response` 格式：`{code, message, data}`

**列表响应:**
```go
type PaginatedResponse struct {
    Items interface{} `json:"items"`
    Total int64       `json:"total"`
    Page  int         `json:"page"`
    Size  int         `json:"size"`
}
```

**凭证详情（不暴露 secret）:**
```go
type CredentialResponse struct {
    ID        uint   `json:"id"`
    Name      string `json:"name"`
    Type      string `json:"type"`
    Username  string `json:"username"`
    CreatedAt string `json:"createdAt"`
    // Secret 字段不暴露
}
```

### 错误响应
```go
// 400 Bad Request - 参数错误
response.Error(c, 400, "invalid interpreter: must be one of bash, sh, python3")

// 404 Not Found - 资源不存在
response.Error(c, 404, "credential not found")

// 413 Payload Too Large - 脚本超限
response.Error(c, 413, "script size exceeds 64KB limit")

// 500 Internal Server Error - 加密失败等
response.Error(c, 500, "failed to encrypt credential")
```

---

## 6. Implementation Approaches Considered

### 加密实现路径

**方案 A: 应用层加密 + GORM 回调**
- 在 GORM 模型上使用 BeforeSave/AfterFind 钩子自动加解密
- 优点：调用方无感知
- 缺点：隐式行为可能导致意外性能问题

**方案 B: Service 层显式加解密**
- 加密/解密逻辑在 Service 层显式调用
- 优点：明确可控，易于测试
- 缺点：调用方需要记住调用加解密

**推荐: 方案 B**
- 与现有 Service 层架构一致
- 加解密作为独立 pkg (`pkg/crypto/aes.go`)
- Service 层组合使用

### 密钥来源

**方案 A: 环境变量直接读取**
- `os.Getenv("AES_KEY")`
- 简单直接
- 缺点：启动时必须存在

**方案 B: 配置结构体注入**
- `config.Config` 添加 `AESKey` 字段
- Viper 自动从环境变量/配置文件读取
- 统一配置管理

**推荐: 方案 B**
- 与现有配置管理模式一致
- 支持 `viper.AutomaticEnv()` 绑定

---

## 7. Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| AES_KEY 未设置导致启动失败 | Low | High | 启动时校验密钥存在性，提供明确错误信息 |
| 密文数据库存储损坏 | Low | High | GCM tag 校验，解密失败返回明确错误 |
| 64KB 限制导致大脚本无法存储 | Medium | Low | 文档说明限制，超限返回 413 错误 |
| SSH 连接池耗尽（批量测试） | Medium | Medium | 配置 maxConcurrency 控制，默认 5 |
| 私钥格式解析失败 | Medium | Medium | ssh.ParsePrivateKey 错误转换为用户友好信息 |
| GORM many2many 查询 N+1 | Low | Medium | 使用 Preload 预加载关联数据 |

---

## 8. Recommendations

### 文件结构
```
models/
  credential.go      # 凭证模型 + HostCredential 连接表
  host.go           # 主机模型
  script.go         # 脚本模型

pkg/
  crypto/
    aes.go          # AES-256-GCM 加解密工具
    aes_test.go     # 单元测试

services/
  credential_svc.go  # 凭证 CRUD + 加密
  host_svc.go        # 主机 CRUD + 连接测试
  script_svc.go      # 脚本 CRUD

controllers/
  credential_ctrl.go
  host_ctrl.go
  script_ctrl.go

routes/
  credentials.go     # 凭证路由注册
  hosts.go          # 主机路由注册
  scripts.go        # 脚本路由注册
```

### 配置项
```yaml
# config.yaml
ssh:
  maxConcurrency: 5
  timeout: 30  # seconds

security:
  aesKey: "${AES_KEY}"  # 环境变量引用
```

### 优先级
1. `pkg/crypto/aes.go` — 加密基础设施，先写测试
2. `models/credential.go, host.go, script.go` — 数据模型
3. `models/init.go` — 添加 AutoMigrate
4. Service 层 CRUD + 业务逻辑
5. Controller + Routes
6. 集成测试

---

## 9. Downstream Integration Points

**Phase 4 需要:**
- `Credential` 模型：SSH 认证
- `Host` 模型：连接目标
- `Script` 模型：执行内容
- `TestSSHConnection()` 函数：连接测试
- `BatchTestHosts()` 函数：批量测试

**Phase 5 需要:**
- `Script.Content` 字段：读取脚本内容
- `Host.Hostname`, `Host.Port`：SSH 连接参数
- `Credential.Username` + `Credential.Secret`：认证信息

---

## RESEARCH COMPLETE
