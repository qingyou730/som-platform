# Stack Research

**Domain:** Automation Execution (SSH + WebSocket Real-time Logs)
**Researched:** 2026-04-22
**Confidence:** MEDIUM (外部验证工具受限，基于训练数据和项目现有依赖)

## Recommended Stack

### SSH Client

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| golang.org/x/crypto/ssh | v0.50.0 (已有) | SSH客户端连接和会话执行 | Go官方维护，事实标准，v0.50.0已存在于go.mod |
| golang.org/x/crypto/bcrypt | (标准库) | 密码哈希 | Go标准库包含，v1.0已验证 |

**验证状态:** golang.org/x/crypto v0.50.0 已存在于 go.mod，无需新增依赖。

### WebSocket (Go Backend)

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| github.com/coder/websocket | v1.8.x | WebSocket服务端 | nhooyr/websocket的继任者，活跃维护，高性能 |
| nhooyr/websocket | - | 迁移参考 | 已被coder/websocket取代 |

**状态确认:** 项目现有STACK.md已标注"Gorilla WebSocket 已归档，不推荐"，推荐使用nhooyr/websocket(coder/websocket)。

### WebSocket (React Frontend)

| Technology | Version | Purpose | When to Use |
|------------|---------|---------|-------------|
| native WebSocket API | 内置 | 基础WebSocket连接 | 简单连接场景 |
| @tanstack/react-query | v5.x (已有) | 数据获取/缓存 | API调用管理，替代WebSocket封装 |
| zustand | v5.x (已有) | 状态管理 | WebSocket消息状态存储 |

**推荐方案:** 使用原生WebSocket API，无需新增前端依赖。理由：
- SOM-Platform使用SSE处理告警推送，WebSocket仅用于执行日志流
- 原生API轻量，搭配Zustand管理连接状态足够
- React 19对WebSocket支持完善

### Credential Encryption

| Technology | Source | Purpose | When to Use |
|------------|--------|---------|-------------|
| crypto/aes | Go标准库 | AES加密 | 凭证加密存储 |
| crypto/cipher | Go标准库 | 分组密码模式 | GCM模式认证加密 |
| crypto/rand | Go标准库 | 随机数生成 | IV/Nonce生成 |

**推荐使用 AES-256-GCM** — 提供认证加密，防止篡改，比CBC模式更安全。

---

## Supporting Libraries

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| github.com/google/uuid | v1.6.0 (已有) | UUID生成 | 任务ID、会话ID生成 |
| viper | v1.21.0 (已有) | 配置管理 | SSH密钥路径、加密配置 |
| zap | v1.27.1 (已有) | 日志 | SSH执行日志记录 |

---

## Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| ssh-keygen | 密钥生成和测试 | 用于生成测试用SSH密钥对 |
| WireShark/tshark | 调试SSH流量 | 仅开发环境，排查连接问题 |

---

## Installation

```bash
# Go后端 — 仅WebSocket库需新增
go get github.com/coder/websocket@v1.8.12

# crypto/aes, crypto/cipher, crypto/rand 为Go标准库，无需安装

# 前端 — 无需新增依赖
# WebSocket使用原生API，配合Zustand(v5已有)管理状态
```

---

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| coder/websocket | gorilla/websocket | 永远不 — gorilla已归档 |
| golang.org/x/crypto/ssh | github.com/h攻坚ssh/ssh2 | 仅当你需要SFTP/SCP时才考虑 |
| 原生WebSocket | socket.io-client | 仅当你需要自动重连+房间等复杂特性时才考虑 |

**不建议使用ssh2库的原因：** 需要CGO依赖(libssh2)，增加部署复杂度，且功能重叠。

---

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| gorilla/websocket | 2022年后进入归档状态，不再维护 | coder/websocket |
| github.com/h攻坚ssh/ssh2 | CGO依赖，部署复杂 | golang.org/x/crypto/ssh |
| 自研加密方案 | 容易出现密钥管理、IV重放等漏洞 | Go标准库crypto/aes |
| socket.io | 额外依赖，WebSocket场景不需要 | 原生WebSocket API |

---

## Stack Patterns by Variant

**如果连接需要SFTP传输文件：**
- 额外添加 `github.com/pkg/sftp` 配合 golang.org/x/crypto/ssh
- 因为sftp同样基于SSH协议，共用连接

**如果需要代理跳转(Bastion Host)：**
- golang.org/x/crypto/ssh 支持 `ssh.ClientConfig` 配置代理
- 通过 `ssh.Dial("tcp", bastionAddr, config)` 建立跳板连接

---

## Version Compatibility

| Package | Compatible With | Notes |
|---------|-----------------|-------|
| golang.org/x/crypto v0.50.0 | Go 1.24+ | go.mod已锁定Go 1.25.0 |
| github.com/coder/websocket v1.8.x | Go 1.21+ | HTTP/1.1和HTTP/2都支持 |
| crypto/aes (标准库) | 任意Go版本 | Go标准库，无版本问题 |

---

## Implementation Notes

### SSH执行模式

```go
// 标准SSH会话执行模式
config := &ssh.ClientConfig{
    User:            username,
    Auth:            []ssh.AuthMethod{passwordAuth, keyAuth},
    HostKeyCallback: ssh.InsecureIgnoreHostKey(), // 测试环境
}

client, err := ssh.Dial("tcp", host+":22", config)
session, err := client.NewSession()
defer session.Close()

// 执行命令并获取输出
output, err := session.CombinedOutput("ls -la")
```

### AES-256-GCM加密凭证

```go
// 加密函数
func Encrypt(plaintext, key []byte) ([]byte, error) {
    block, _ := aes.NewCipher(key)
    gcm, _ := cipher.NewGCM(block)
    nonce := make([]byte, gcm.NonceSize())
    rand.Read(nonce)
    return gcm.Seal(nonce, nonce, plaintext, nil), nil
}

// 解密函数
func Decrypt(ciphertext, key []byte) ([]byte, error) {
    block, _ := aes.NewCipher(key)
    gcm, _ := cipher.NewGCM(block)
    nonceSize := gcm.NonceSize()
    nonce, ciphertext := ciphertext[:nonceSize], ciphertext[nonceSize:]
    return gcm.Open(nil, nonce, ciphertext, nil)
}
```

### WebSocket日志流

```go
// 后端: 使用coder/websocket
func handleExecLog(w http.ResponseWriter, r *http.Request) {
    conn, err := websocket.Accept(w, r, nil)
    defer conn.Close(websocket.StatusNormalClosure, "")

    // Stream logs to client
    for logLine := range logCh {
        conn.Write(r.Context(), websocket.MessageText, []byte(logLine))
    }
}

// 前端: 原生WebSocket
const ws = new WebSocket(`ws://${location.host}/api/exec/logs/${taskId}`)
ws.onmessage = (e) => console.log(e.data)
```

---

## Sources

- go.mod — golang.org/x/crypto v0.50.0 (已验证存在)
- 现有 .planning/research/STACK.md — coder/websocket偏好已建立
- Go标准库文档 (训练数据) — crypto/aes, crypto/cipher, crypto/ssh
- github.com/coder/websocket — nhooyr/websocket继任者状态 (训练数据)
- github.com/gorilla/websocket — 归档状态 (训练数据)

---

*Stack research for: Automation Execution Feature (v1.1)*
*Researched: 2026-04-22*
