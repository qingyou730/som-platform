# Feature Landscape: Automation Execution

**Domain:** 自动化运维执行引擎
**Researched:** 2026-04-22
**Confidence:** MEDIUM (基于行业标准模式，非特定库验证)

## Executive Summary

自动化执行平台的核心是**安全存储凭证**、**可靠执行脚本**、**实时反馈结果**。SSH执行模式适合50-200人规模，无需agent部署，复杂度可控。

**关键设计决策:**
- 凭证加密存储: AES-256-GCM + 用户密钥派生
- 执行模式: 并行SSH + goroutine worker pool
- 日志流: WebSocket广播 + Redis Pub/Sub
- 执行记录: 状态机管理 + 审计日志

---

## 1. SSH凭证管理 (Credential Management)

### 1.1 Table Stakes (必须有)

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 密码凭证存储 | 最常用的SSH认证方式 | Low | 需加密 |
| 私钥凭证存储 | Linux运维标准方式 | Medium | 支持 passphrase |
| 凭证加密 | 防止数据库泄露 | Medium | AES-256-GCM |
| 关联主机 | 凭证绑定到多个主机 | Low | N:M关系 |

### 1.2 Differentiators (差异化)

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| 凭证分组 | 按环境/业务分类管理 | Low | 减少重复输入 |
| 凭证使用审计 | 谁在什么时间用了哪个凭证 | Medium | 安全合规 |
| 私钥指纹识别 | 快速识别已有凭证 | Low | SHA256指纹 |

### 1.3 Anti-Features (不要做)

| Anti-Feature | Why Avoid | What to Do Instead |
|--------------|-----------|-------------------|
| 明文存储凭证 | 数据库泄露风险 | 加密存储 |
| 凭证导出功能 | 凭证泄露风险 | 只用于执行，不展示 |
| 共享凭证无审计 | 责任无法追溯 | 记录使用日志 |

### 1.4 凭证加密方案

**推荐: AES-256-GCM + 用户密钥派生**

```
用户密码 → PBKDF2(10000 iterations) → Master Key
Master Key + random IV → AES-256-GCM 加密凭证
```

**实现要点:**
- 不存储原始密码，只存储盐值和加密后的凭证
- IV (Initialization Vector) 每次加密随机生成
- 数据库只存: `encrypted_data`, `iv`, `salt`, `algorithm`
- 解密时需要用户提供密码或从Session获取密钥

**代码结构:**
```go
// Credential 存储模型
type SSHCredential struct {
    ID             uint   `gorm:"primaryKey"`
    Name           string `gorm:"size:100;not null"`        // 凭证名称
    Type           string `gorm:"size:10;not null"`         // "password" | "private_key"
    EncryptedData  []byte `gorm:"type:blob;not null"`      // 加密后的凭证
    IV             []byte `gorm:"type:blob;not null"`      // 初始向量
    Salt           []byte `gorm:"type:blob;not null"`      // PBKDF2盐值
    Fingerprint    string `gorm:"size:100"`                // 私钥指纹(可选)
    UserID         uint   `gorm:"index;not null"`           // 创建者
    CreatedAt      time.Time
    UpdatedAt      time.Time
}
```

---

## 2. SSH主机管理 (Host Management)

### 2.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 主机基础信息 | IP/主机名/端口 | Low | 已有资产表可扩展 |
| 关联凭证 | 执行时使用哪个凭证 | Low | 外键关联 |
| 连接测试 | 验证凭证+主机可用 | Low | 快速反馈 |
| 主机分组 | 按环境/业务分类 | Low | 批量执行需要 |

### 2.2 Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| 连接池管理 | 复用SSH连接，提升性能 | Medium | 减少SSH握手开销 |
| 批量连接测试 | 一次测试多台主机 | Medium | 并发连接测试 |

### 2.3 主机凭证关联

```go
// Host 扩展已有Server模型
type SSHHost struct {
    ID             uint   `gorm:"primaryKey"`
    ServerID       uint   `gorm:"uniqueIndex;not null"`    // 关联资产表
    CredentialID   uint   `gorm:"index;not null"`         // 关联凭证
    SSHPort        int    `gorm:"default:22"`             // SSH端口
    SSHUser        string `gorm:"size:100;not null"`      // SSH用户名
    LastTestAt     *time.Time`                             // 最后测试时间
    LastTestResult string `gorm:"size:20"`                // "success" | "failed"
    CreatedAt      time.Time
    UpdatedAt      time.Time
}
```

---

## 3. 脚本管理 (Script Management)

### 3.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 脚本内容存储 | 上传脚本到数据库 | Low | TEXT/LongText |
| 多解释器支持 | Bash/Python/Perl等 | Low | 解释器字段 |
| 版本管理 | 脚本修改历史 | Medium | 可选，v2考虑 |
| 脚本分类 | 按用途/环境分类 | Low | 目录结构 |

### 3.2 Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| 参数化脚本 | 运行时传入变量 | Medium | ${param_name} 占位符 |
| 脚本模板 | 预定义脚本快速复用 | Low | 变量替换 |
| 脚本导入导出 | 批量迁移 | Low | YAML/JSON格式 |

### 3.3 Script存储模型

```go
type Script struct {
    ID          uint   `gorm:"primaryKey"`
    Name        string `gorm:"size:100;not null"`         // 脚本名称
    Description string `gorm:"size:500"`                  // 脚本描述
    Interpreter string `gorm:"size:50;not null"`          // "bash" | "python" | "perl" | "powershell"
    Content     string `gorm:"type:longtext;not null"`    // 脚本内容
    Parameters  string `gorm:"type:json"`                // 参数定义 JSON
    Category    string `gorm:"size:50"`                  // 分类: "deploy" | "monitor" | "backup"
    UserID      uint   `gorm:"index;not null"`            // 创建者
    CreatedAt   time.Time
    UpdatedAt   time.Time
}

// Parameters JSON示例
// [{"name": "env", "type": "string", "required": true, "default": "prod"}, {"name": "timeout", "type": "int", "required": false, "default": "300"}]
```

---

## 4. 执行引擎 (Execution Engine)

### 4.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 异步执行 | 脚本执行时间长，不能阻塞 | Low | goroutine + context |
| 串行执行 | 按顺序逐台执行 | Low | 便于调试 |
| 并行执行 | 多台同时执行，提升效率 | Medium | worker pool |
| 执行状态跟踪 | 知道执行到哪了 | Low | 状态机 |
| 执行取消 | 取消正在执行的脚本 | Low | context cancellation |

### 4.2 Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| WebSocket实时日志 | 实时看到执行输出 | Medium | 核心差异 |
| 增量输出 | 实时看到每行输出 | Low | stdout/stderr分离 |
| 超时控制 | 防止脚本卡死 | Low | context timeout |
| 并发数控制 | 避免对主机压力太大 | Low | semaphore |

### 4.3 执行模式

**模式A: 串行执行 (Sequential)**
```
Host1 → 执行完成 → Host2 → 执行完成 → Host3
```
- 优点: 简单，资源占用低，日志顺序清晰
- 缺点: 慢，多台主机时总时间 = Σ单台时间
- 适用: 调试、关键操作、需要按顺序的场景

**模式B: 并行执行 (Parallel)**
```
Host1 ─┐
Host2 ─┼─→ 同时执行 → 汇总结果
Host3 ─┘
```
- 优点: 快，多台主机总时间 ≈ 最慢那台
- 缺点: 日志乱序，需要额外处理
- 适用: 批量操作、无依赖的操作

**模式C: 分组并行 (Grouped)**
```
[Host1, Host2] → 并行 → [Host3, Host4] → 并行
```
- 优点: 控制并发数，避免主机压力
- 缺点: 实现复杂度高
- 适用: 超大规模部署，数百台主机

### 4.4 执行状态机

```go
type ExecutionStatus string

const (
    StatusPending    ExecutionStatus = "pending"    // 等待执行
    StatusRunning    ExecutionStatus = "running"    // 执行中
    StatusSuccess    ExecutionStatus = "success"    // 全部成功
    StatusPartial    ExecutionStatus = "partial"    // 部分成功
    StatusFailed     ExecutionStatus = "failed"     // 全部失败
    StatusCancelled  ExecutionStatus = "cancelled"  // 已取消
)

type Execution struct {
    ID            uint            `gorm:"primaryKey"`
    ScriptID      uint            `gorm:"index;not null"`
    UserID        uint            `gorm:"index;not null"`
    Mode          string          `gorm:"size:20;not null"`  // "sequential" | "parallel"
    Status        ExecutionStatus `gorm:"size:20;not null"`
    Parameters    string          `gorm:"type:json"`          // 执行参数
    TotalHosts    int             `gorm:"default:0"`          // 总主机数
    SuccessCount  int             `gorm:"default:0"`          // 成功数
    FailedCount   int             `gorm:"default:0"`          // 失败数
    StartedAt     *time.Time
    FinishedAt    *time.Time
    CreatedAt     time.Time
    UpdatedAt     time.Time
}
```

### 4.5 Worker Pool 实现

```go
type Executor struct {
    workers int
    jobs    chan ExecutionJob
    results chan ExecutionResult
}

type ExecutionJob struct {
    HostID        uint
    ScriptID      uint
    CredentialID  uint
    Parameters    map[string]string
    ExecutionID   uint
}

type ExecutionResult struct {
    ExecutionID uint
    HostID      uint
    Status      string          // "success" | "failed"
    ExitCode    int
    Output      string          // stdout + stderr
    Duration    time.Duration
    StartedAt   time.Time
    FinishedAt  time.Time
}
```

---

## 5. 实时日志架构 (Real-time Log Streaming)

### 5.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| WebSocket连接 | 浏览器实时接收日志 | Medium | 已有websocket库 |
| 日志持久化 | 执行记录要存库 | Low | 可选，先存内存 |
| 执行历史查询 | 回顾历史执行 | Low | 分页查询 |

### 5.2 Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| 多端同步 | 多人同时查看同一执行 | Medium | Redis Pub/Sub |
| 日志过滤 | 只看ERROR/WARN | Low | 前端过滤 |
| 日志下载 | 执行后可下载完整日志 | Low | 导出文件 |

### 5.3 架构设计

**WebSocket + Redis Pub/Sub 架构:**

```
[SSH执行器] → [Redis Pub/Sub] → [WebSocket Hub] → [浏览器]
                    ↓
              [日志持久化]
```

**流程:**
1. 浏览器建立WebSocket连接，订阅 `execution:{id}` 频道
2. 执行器执行SSH命令，实时捕获输出
3. 执行器将输出发布到Redis `execution:{id}` 频道
4. WebSocket Hub接收并广播给所有订阅者
5. 同时异步持久化到数据库

**关键实现:**

```go
// Redis Pub/Sub 频道命名
const channelPrefix = "execution:"

// 发布执行日志
func PublishLog(executionID uint, log []byte) error {
    return redis.Publish(ctx, fmt.Sprintf("%s%d", channelPrefix, executionID), log).Err()
}

// WebSocket Hub
type WSHub struct {
    clients    map[*WSClient]map[string]bool  // client -> executionID -> subscribed
    register   chan *Subscription
    unregister chan *Subscription
    broadcast  chan *Message
}

type Subscription struct {
    Client       *WSClient
    ExecutionID  uint
}

type Message struct {
    ExecutionID  uint
    HostID       uint
    Type         string  // "stdout" | "stderr" | "status" | "complete"
    Content      string
    Timestamp    time.Time
}
```

### 5.4 日志消息格式

```json
{
    "execution_id": 123,
    "host_id": 456,
    "type": "stdout",
    "content": "[2026-04-22 10:00:00] Deploying application...\n",
    "timestamp": "2026-04-22T10:00:00Z"
}
```

**消息类型:**
- `stdout`: 标准输出
- `stderr`: 错误输出
- `status`: 状态变化 (running → success/failed)
- `complete`: 执行完成，包含汇总信息

---

## 6. 执行历史与审计 (History & Audit)

### 6.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 执行记录查询 | 回顾历史执行 | Low | 分页、筛选 |
| 执行详情 | 查看完整输出 | Low | 日志关联 |
| 执行状态统计 | 成功率等 | Low | 聚合查询 |

### 6.2 Differentiators

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| 执行差异对比 | 对比两次执行输出 | Medium | v2特性 |
| 失败自动重试 | 网络抖动时自动重试 | Medium | 可配置重试次数 |
| 执行通知 | 完成后通知 | Low | WebSocket + 企微 |

### 6.3 执行记录模型

```go
// ExecutionHost 每台主机的执行记录
type ExecutionHost struct {
    ID            uint      `gorm:"primaryKey"`
    ExecutionID   uint      `gorm:"index;not null"`
    HostID        uint      `gorm:"index;not null"`
    CredentialID  uint      `gorm:"not null"`
    Status        string    `gorm:"size:20;not null"`     // "pending" | "running" | "success" | "failed"
    ExitCode      int       `gorm:"default:-1"`
    Output        string    `gorm:"type:longtext"`        // 完整输出
    StartedAt     *time.Time
    FinishedAt    *time.Time
    Duration      int       `gorm:"default:0"`            // 持续时间(秒)
    CreatedAt     time.Time
    UpdatedAt     time.Time
}

// ExecutionLog 实时日志(可选择持久化)
type ExecutionLog struct {
    ID            uint      `gorm:"primaryKey"`
    ExecutionID   uint      `gorm:"index;not null"`
    HostID        uint      `gorm:"index;not null"`
    Type          string    `gorm:"size:20;not null"`     // "stdout" | "stderr"
    Content       string    `gorm:"type:text"`
    LineNumber    int       `gorm:"not null"`            // 行号
    Timestamp     time.Time `gorm:"not null"`
}
```

---

## 7. 权限控制 (Permission Control)

### 7.1 Table Stakes

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| 管理员专属 | 只有admin能执行 | Low | Casbin RBAC |
| 凭证权限分离 | 可以管理凭证但不能执行 | Medium | v2考虑 |
| 执行审批 | 高风险操作需要审批 | Medium | v2考虑 |

### 7.2 Casbin 权限模型

```csv
p, admin, /api/v1/executions, (GET|POST|DELETE)
p, admin, /api/v1/scripts, (GET|POST|PUT|DELETE)
p, admin, /api/v1/credentials, (GET|POST|PUT|DELETE)
p, admin, /api/v1/hosts, (GET|POST|PUT|DELETE)
```

---

## 8. Feature Dependencies

```
┌─────────────────────────────────────────────────────────────────┐
│                        自动化执行 v1.1                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐      │
│  │  凭证管理     │───▶│  主机管理     │───▶│  脚本管理     │      │
│  │  Credential  │    │  SSHHost     │    │  Script      │      │
│  └──────────────┘    └──────────────┘    └──────────────┘      │
│         │                   │                   │               │
│         └───────────────────┴───────────────────┘               │
│                             │                                    │
│                             ▼                                    │
│                    ┌──────────────┐                              │
│                    │  执行引擎     │                              │
│                    │  Executor    │                              │
│                    └──────────────┘                              │
│                             │                                    │
│              ┌──────────────┼──────────────┐                   │
│              ▼              ▼              ▼                   │
│       ┌───────────┐  ┌───────────┐  ┌───────────┐              │
│       │ WebSocket │  │ 执行记录   │  │ 审计日志   │              │
│       │ 实时日志   │  │ History   │  │ AuditLog  │              │
│       └───────────┘  └───────────┘  └───────────┘              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**依赖关系:**
- 凭证管理: 独立模块，无前置依赖
- 主机管理: 依赖资产表(Server)，可扩展
- 脚本管理: 独立模块
- 执行引擎: 依赖凭证+主机+脚本，是核心模块
- 实时日志: 依赖执行引擎，WebSocket基础设施

---

## 9. MVP推荐

### 优先级排序

**Phase 1 (必须):**
1. 凭证加密存储 (密码 + 私钥)
2. 主机-凭证关联 + 连接测试
3. 脚本CRUD + 多解释器
4. 串行执行 + 状态跟踪
5. 执行历史查询

**Phase 2 (差异化):**
1. WebSocket实时日志
2. 并行执行
3. 执行取消

**Phase 3 (增强):**
1. 脚本参数化
2. 批量执行
3. 通知集成

### 简化决策

| Feature | MVP | v1.1 | v2 |
|---------|-----|------|-----|
| 密码凭证 | ✅ | ✅ | |
| 私钥凭证 | | ✅ | |
| 凭证加密 | ✅ | ✅ | |
| 连接测试 | ✅ | ✅ | |
| 串行执行 | ✅ | ✅ | |
| 并行执行 | | ✅ | |
| WebSocket日志 | | ✅ | |
| 执行取消 | | ✅ | |
| 脚本参数化 | | | ✅ |
| 执行审批 | | | ✅ |

---

## 10. 技术栈建议

| Category | Library | Purpose | Notes |
|----------|---------|---------|-------|
| SSH Client | golang.org/x/crypto/ssh | 官方库，SSH协议实现 | 标准库 |
| SSH Client High-Level | github.com/pkg/sftp | SFTP支持(可选) | 需配SSH |
| WebSocket | github.com/coder/websocket | nhooyr/websocket继任者 | 已归档Gorilla |
| Redis | github.com/redis/go-redis/v9 | Pub/Sub消息分发 | 已有go-redis |
| 加密 | golang.org/x/crypto | AES-256-GCM, PBKDF2 | 标准库 |

---

## Sources

- **MEDIUM Confidence**: SSH执行模式基于行业标准(Ansible, Rundeck模式)
- **MEDIUM Confidence**: WebSocket实时日志基于常见WebSocket最佳实践
- **LOW Confidence**: 具体库版本和API需在实现时验证
