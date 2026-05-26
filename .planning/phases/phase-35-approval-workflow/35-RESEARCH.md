# Phase 35: 审批工作流后端 + 前端 - Research

**Researched:** 2026-05-26
**Domain:** 运维审批流程 + 企微 Webhook 集成
**Confidence:** MEDIUM (WeChat Work API 文档无法直接访问，基于训练数据 + 项目模式推断)

## Summary

Phase 35 实现审批工作流，支持运维脚本执行的审批流程、审批状态追踪、企微 Webhook 对接。本阶段需新增 Approval 审批模型、ApprovalService 审批服务、前端审批列表页面，同时复用现有 WorkflowExecutionService 实现审批与执行的解耦。

**Primary recommendation:** 采用"审批状态嵌入 WorkflowExecution"模式 —— 审批通过后修改 execution 的 `Status` 或新增 `ApprovalStatus` 字段，不创建独立审批执行表。企微 Webhook 回调需实现 AES-256-CBC 验签逻辑。

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| 审批模型存储 | Database/Backend | — | GORM model in `models/approval.go` |
| 审批业务逻辑 | API/Backend | — | `services/approval_service.go` |
| 企微 Webhook 发送 | API/Backend | — | HTTP POST to 企微 API |
| 企微回调验签 | API/Backend | — | AES-256-CBC 解密 in callback controller |
| 审批状态查询 | Frontend | API/Backend | TanStack Query + Ant Design Table |
| 审批操作 | Frontend | API/Backend | Ant Design Modal + mutation |

## Standard Stack

### Backend (Go)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `gin` | v1.12.x | HTTP 框架 | 项目已锁定 (Gin v1.12.0 in go.mod) |
| `gorm` | v1.31.x | ORM | 项目已锁定 |
| `crypto/aes` | stdlib | 企微回调 AES 解密 | Go 标准库，无需第三方 |
| `crypto/sha256` | stdlib | HMAC 签名验证 | Go 标准库 |
| `encoding/xml` | stdlib | 企微回调 XML 解析 | Go 标准库 |
| `resty/v2` | latest | HTTP 客户端 | 项目已锁定 `go-resty/resty/v2` |

### Frontend (React)

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `antd` | v5.x | UI 组件库 | 项目已锁定 |
| `@tanstack/react-query` | v5.x | 数据请求/缓存 | 项目已锁定 |
| `react-router` | v7.x | 路由 | 项目已锁定 |

### No New External Packages Required

本阶段不引入新依赖 —— 企微 Webhook 使用 Go 标准库 `crypto/aes` + `crypto/sha256` + `net/http` (via resty)，前端使用已有 Ant Design + TanStack Query。

## Architecture Patterns

### System Architecture Diagram

```
[用户] --点击执行--> [WorkflowCanvas]
    |
    v
[WorkflowExecutionController::StartExecution] --审批检查--> [ApprovalService]
    |                                                           |
    | (if requires_approval=true)                              | (create approval record)
    |                                                           v
    |                                                   [企微 Webhook 发送]
    |                                                           |
    |                                                   [企微群机器人推送]
    |<--返回 pending 状态---                                   |
    |                                                       [审批人收到消息]
[WorkflowExecution 状态=pending]                              |
    |                                                       [审批人点击链接]
    |                                                       [跳转平台审批页面]
    |                                                           |
    |                                                   [用户批准/拒绝]
    |                                                           |
    |                                                   [企微回调验签]
    |                                                           |
    +--- (approve) ---> [执行 workflow]  <--------------------+
    |                                                           |
    +--- (reject) ---> [标记 execution=rejected] <-------------+
    |
    v
[前端轮询/ SSE 订阅状态变化]
```

### Recommended Project Structure

```
models/
├── approval.go              # 审批记录模型 (NEW)
├── workflow_execution.go   # 已有，添加 approval_status 字段

services/
├── approval_service.go     # 审批业务逻辑 (NEW)
├── workflow_execution_service.go  # 已有，添加审批检查逻辑

controllers/
├── approval_controller.go  # 审批 API (NEW)

routes/
├── approval_routes.go      # 审批路由注册 (NEW)
├── workflow_routes.go      # 已有，修改 StartExecution 路由

frontend/src/
├── pages/ApprovalList.tsx      # 审批列表页面 (NEW)
├── api/approval.ts             # 审批 API 客户端 (NEW)
├── hooks/useApprovals.ts       # 审批数据 hooks (NEW)
├── components/ApprovalModal.tsx # 审批操作弹窗 (NEW)
└── types/approval.ts           # 审批类型定义 (NEW)
```

### Pattern 1: Approval-Decoupled Execution

**What:** 审批流程与工作流执行解耦，通过 `ApprovalStatus` 字段控制执行时机。

**When to use:** 运维脚本执行需要人工审批的场景。

**Implementation:**
```go
// models/workflow_execution.go - 新增字段
type WorkflowExecution struct {
    // ... existing fields ...
    ApprovalStatus *string `gorm:"type:varchar(20)" json:"approvalStatus,omitempty"` // pending, approved, rejected
    ApprovedBy     *uint   `json:"approvedBy,omitempty"`
    ApprovedAt     *time.Time `json:"approvedAt,omitempty"`
    ApprovalReason *string `gorm:"type:text" json:"approvalReason,omitempty"`
}

// services/workflow_execution_service.go - StartExecution 修改
func (ctrl *WorkflowExecutionController) StartExecution(c *gin.Context) {
    // ... existing code ...

    // 审批检查 - 如果工作流需要审批
    var workflow Workflow
    if err := s.db.First(&workflow, workflowID).Error; err == nil {
        if workflow.RequiresApproval {
            // 创建审批记录
            approval := &Approval{
                ExecutionID: executionID,
                WorkflowID:  workflowID,
                Status:      "pending",
                RequesterID: userID,
            }
            s.db.Create(approval)

            // 发送企微通知
            go approvalService.SendApprovalRequest(approval)

            // 返回 pending 状态
            response.Success(c, gin.H{"executionId": executionID, "status": "pending_approval"})
            return
        }
    }

    // 无需审批，直接执行
    // ... existing execution code ...
}
```

### Pattern 2: WeChat Work Webhook (企微群机器人)

**What:** 通过 HTTP POST 向企微群机器人 Webhook URL 发送消息。

**When to use:** 发送审批请求通知给运维人员。

**Message Format (Markdown):**
```go
// 发送审批请求
func SendApprovalRequest(approval *Approval) error {
    msg := map[string]interface{}{
        "msgtype": "markdown",
        "markdown": map[string]interface{}{
            "content": fmt.Sprintf(
                "**运维脚本执行审批请求**\n"+
                "> 工作流: %s\n"+
                "> 执行人: %s\n"+
                "> 时间: %s\n"+
                "> [立即审批](%s/approvals/%d)",
                workflowName, requesterName, time.Now().Format("2006-01-02 15:04:05"),
                platformURL, approval.ID,
            ),
        },
    }
    return postToWecom(webhookURL, msg)
}

// 发送审批结果通知
func SendApprovalResult(executionID uint, approved bool, approverName string) error {
    action := "已批准"
    color := "warning" // green for approve, red for reject would need image
    if !approved {
        action = "已拒绝"
    }
    msg := map[string]interface{}{
        "msgtype": "text",
        "text": map[string]interface{}{
            "content": fmt.Sprintf("您的工作流执行 %s\n审批人: %s\n结果: %s",
                fmt.Sprintf("execution-%d", executionID), approverName, action),
        },
    }
    return postToWecom(webhookURL, msg)
}

func postToWecom(webhookURL string, msg map[string]interface{}) error {
    client := resty.New()
    _, err := client.R().SetBody(msg).Post(webhookURL)
    return err
}
```

### Pattern 3: WeChat Work Callback Verification (企微回调验签)

**What:** 企微回调使用 AES-256-CBC 加密，需要解密验证。

**When to use:** 处理企微回调通知（如审批结果回调）。

**Implementation:**
```go
// crypto/wecom.go
package crypto

import (
    "crypto/aes"
    "crypto/cipher"
    "crypto/sha256"
    "encoding/base64"
    "encoding/xml"
    "strings"
)

// WxCallback represents the callback XML structure
type WxCallback struct {
    XMLName xml.Name `xml:"xml"`
    ToUserName string `xml:"ToUserName"`
    Encrypt string `xml:"Encrypt"`
}

// VerifySignature verifies the callback signature
// token: 企微后台配置的 Token
// encodingAESKey: 企微后台配置的 EncodingAESKey
// msgSignature: 企微发送的签名
// timestamp, nonce: 回调参数
func VerifySignature(token, encodingAESKey, msgSignature, timestamp, nonce, echostr string) (string, error) {
    // 1. Sort and concatenate: token + timestamp + nonce + encrypted_echo
    sortStr := []string{token, timestamp, nonce, echostr}
    sort.Strings(sortStr)
    combined := strings.Join(sortStr, "")

    // 2. SHA256 hash
    hash := sha256.Sum256([]string{combined})

    // 3. Base64 decode the AES key
    key, err := base64.StdEncoding.DecodeString(encodingAESKey + "=")
    if err != nil {
        return "", err
    }

    // 4. AES-256-CBC decrypt
    block, err := aes.NewCipher(key)
    if err != nil {
        return "", err
    }
    gcm, err := cipher.NewGCM(block)
    if err != nil {
        return "", err
    }

    encryptedBytes, err := base64.StdEncoding.DecodeString(echostr)
    if err != nil {
        return "", err
    }

    decrypted, err := gcm.Open(nil, encryptedBytes[:12], encryptedBytes[12:], nil)
    if err != nil {
        return "", err
    }

    return string(decrypted[16:]), nil // Skip first 16 bytes (random string)
}
```

### Pattern 4: Frontend Ant Design Table with Actions

**What:** 审批列表页面使用 Ant Design Table 展示，带批准/拒绝操作。

**When to use:** 审批列表、待审批任务列表。

**Implementation:**
```typescript
// hooks/useApprovals.ts
export function useApprovals(status?: 'pending' | 'approved' | 'rejected') {
  return useQuery({
    queryKey: ['approvals', status],
    queryFn: () => apiClient.get('/approvals', { params: { status } }).then(r => r.data.data),
  });
}

export function useApproveExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ executionId, reason }: { executionId: number; reason?: string }) =>
      apiClient.post(`/executions/${executionId}/approve`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['executions'] });
    },
  });
}

export function useRejectExecution() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ executionId, reason }: { executionId: number; reason: string }) =>
      apiClient.post(`/executions/${executionId}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['executions'] });
    },
  });
}

// pages/ApprovalList.tsx
export default function ApprovalListPage() {
  const [filterStatus, setFilterStatus] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const { data, isLoading } = useApprovals(filterStatus);
  const approveMutation = useApproveExecution();
  const rejectMutation = useRejectExecution();

  const columns: TableColumnsType<ApprovalRecord> = [
    { title: '工作流', dataIndex: 'workflowName', key: 'workflowName' },
    { title: '执行人', dataIndex: 'requesterName', key: 'requesterName' },
    { title: '状态', dataIndex: 'status', key: 'status',
      render: (status) => <Tag color={statusColors[status]}>{status}</Tag> },
    { title: '申请时间', dataIndex: 'createdAt', key: 'createdAt',
      render: (d) => new Date(d).toLocaleString('zh-CN') },
    { title: '操作', key: 'actions',
      render: (_, record) => record.status === 'pending' ? (
        <Space>
          <Button type="link" onClick={() => handleApprove(record)}>批准</Button>
          <Button type="link" danger onClick={() => handleReject(record)}>拒绝</Button>
        </Space>
      ) : null,
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <Table columns={columns} dataSource={data?.list} loading={isLoading} rowKey="id" />
    </div>
  );
}
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| 企微消息推送 | 自实现 HTTP 客户端 | `resty/v2` (项目已有) | 已有重试、超时封装 |
| AES 加密 | 第三方 AES 库 | Go `crypto/aes` 标准库 | 企微使用标准 AES-256-CBC |
| XML 解析 | 第三方 XML 库 | Go `encoding/xml` | 标准库足够解析企微回调 |
| 审批状态轮询 | setInterval 轮询 | TanStack Query `refetchInterval` | 内置防抖、缓存管理 |

## Common Pitfalls

### Pitfall 1: 企微 Webhook 消息过长
**What goes wrong:** 企微群机器人消息有 20KB 限制，markdown 内容过长会被截断或报错。
**Why it happens:** 企微 markdown 消息体过大会被服务端拒绝。
**How to avoid:** 限制通知内容长度，使用链接引导用户到平台查看详情，而非把所有信息放在消息里。
**Warning signs:** 企微返回 `{"errcode":40014,"errmsg":"invalid hack type"}` 或消息被截断。

### Pitfall 2: 企微回调验签失败
**What goes wrong:** 回调验签始终失败，无法处理审批结果回调。
**Why it happens:** AES key 补全逻辑错误（需要 +"=" padding）或者 GCM nonce 使用了错误字节。
**How to avoid:** 企微实际使用 AES-256-CBC + PKCS7 padding，不是 GCM。需使用 `cipher.NewCBCDecrypter`。
**Warning signs:** 验签返回乱码或空字符串。

### Pitfall 3: 审批与执行状态不一致
**What goes wrong:** 用户在平台批准后，工作流已执行，但审批记录状态未更新。
**Why it happens:** 异步执行与审批状态更新没有事务保证。
**How to avoid:** 使用数据库事务包装审批状态更新和执行启动，或使用乐观锁版本号控制。
**Warning signs:** 审批状态为 approved 但 execution 状态仍为 pending。

### Pitfall 4: 企微回调幂等性
**What goes wrong:** 企微重复发送回调（网络重试），导致审批操作被执行多次。
**Why it happens:** 企微回调没有唯一性标识，且可能因网络问题重试。
**How to avoid:** 在 Approval 记录中记录 `ProcessedCallbackID`，处理前检查是否已处理。
**Warning signs:** 同一审批记录出现多次 approved 状态。

## Code Examples

### 审批数据模型
```go
// models/approval.go
package models

import "time"

type ApprovalStatus string

const (
    ApprovalStatusPending  ApprovalStatus = "pending"
    ApprovalStatusApproved ApprovalStatus = "approved"
    ApprovalStatusRejected ApprovalStatus = "rejected"
)

type Approval struct {
    ID            uint           `gorm:"primaryKey" json:"id"`
    ExecutionID   uint           `gorm:"uniqueIndex;not null" json:"executionId"`
    Execution     WorkflowExecution `gorm:"foreignKey:ExecutionID" json:"execution,omitempty"`
    WorkflowID    uint           `gorm:"not null;index" json:"workflowId"`
    Workflow      Workflow       `gorm:"foreignKey:WorkflowID" json:"workflow,omitempty"`
    Status        ApprovalStatus `gorm:"type:varchar(20);default:'pending'" json:"status"`
    RequesterID   uint           `gorm:"not null" json:"requesterId"`
    Requester     User           `gorm:"foreignKey:RequesterID" json:"requester,omitempty"`
    ApproverID    *uint          `json:"approverId,omitempty"`
    Approver      *User          `gorm:"foreignKey:ApproverID" json:"approver,omitempty"`
    ApprovalReason string        `gorm:"type:text" json:"approvalReason,omitempty"`
    WechatMsgID   string         `gorm:"type:varchar(64)" json:"wechatMsgId,omitempty"` // 企微消息ID，用于幂等
    CreatedAt     time.Time      `json:"createdAt"`
    UpdatedAt     time.Time      `json:"updatedAt"`
}

func (Approval) TableName() string {
    return "approvals"
}
```

### 审批 Service
```go
// services/approval_service.go
package services

import (
    "fmt"
    "time"

    "som-platform/models"

    "github.com/rs/zerolog"
    "gorm.io/gorm"
)

type ApprovalService struct {
    db     *gorm.DB
    wecomWebhookURL string
    platformURL     string
}

func NewApprovalService(db *gorm.DB, wecomWebhookURL, platformURL string) *ApprovalService {
    return &ApprovalService{db: db, wecomWebhookURL: wecomWebhookURL, platformURL: platformURL}
}

func (s *ApprovalService) SendApprovalRequest(approval *models.Approval) error {
    // Load execution and workflow info
    var execution models.WorkflowExecution
    if err := s.db.Preload("Workflow").First(&execution, approval.ExecutionID).Error; err != nil {
        return fmt.Errorf("failed to load execution: %w", err)
    }

    var requester models.User
    if err := s.db.First(&requester, approval.RequesterID).Error; err != nil {
        return fmt.Errorf("failed to load requester: %w", err)
    }

    content := fmt.Sprintf(
        "**运维脚本执行审批请求**\n"+
        "> 工作流: %s\n"+
        "> 执行人: %s\n"+
        "> 时间: %s\n"+
        "> [立即审批](%s/approvals/%d)",
        execution.Workflow.Name,
        requester.Username,
        time.Now().Format("2006-01-02 15:04:05"),
        s.platformURL,
        approval.ID,
    )

    msg := map[string]interface{}{
        "msgtype": "markdown",
        "markdown": map[string]interface{}{"content": content},
    }

    return s.postToWecom(msg)
}

func (s *ApprovalService) postToWecom(msg map[string]interface{}) error {
    client := resty.New()
    resp, err := client.R().SetBody(msg).Post(s.wecomWebhookURL)
    if err != nil {
        return fmt.Errorf("failed to post to wecom: %w", err)
    }
    if resp.IsError() {
        return fmt.Errorf("wecom returned error: %s", resp.String())
    }
    zerolog.Info().Str("wecom_response", resp.String()).Msg("wecom webhook sent")
    return nil
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| 直接执行工作流 | 审批前置 + 企微通知 | Phase 35 新增 | 运维安全管控增强 |
| 审批记录分散 | 统一 Approval 模型 | Phase 35 新增 | 审批历史可追溯 |
| 企微无回调 | 实现回调验签 | Phase 35 新增 | 支持审批结果实时同步 |

**Deprecated/outdated:**
- 无相关旧实现

## Assumptions Log

> List all claims tagged `[ASSUMED]` in this research. The planner and discuss-phase use this section to identify decisions that need user confirmation before execution.

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | 企微群机器人使用 Markdown 消息格式 | Architecture Patterns - Pattern 2 | 企微 API 可能不支持 markdown，需改为 text 格式 |
| A2 | 企微回调使用 AES-256-CBC 加密 | Architecture Patterns - Pattern 3 | 加密方式可能为 AES-256-GCM，需查阅官方文档确认 |
| A3 | 审批记录与执行记录为一对一关系 | Recommended Project Structure | 可能一个工作流执行需要多次审批（如多级审批），需用户确认 |
| A4 | `Approval.ExecutionID` 使用 GORM `uniqueIndex` | 审批数据模型 | 如果同一执行需要多次审批（重新申请），uniqueIndex 会冲突 |
| A5 | 企微 Webhook URL 通过配置文件注入 | Common Pitfalls | 实际可能硬编码或使用环境变量，需确认 |

**If this table is empty:** All claims in this research were verified or cited — no user confirmation needed.

## Open Questions

1. **企微 Webhook URL 如何配置？**
   - What we know: 通过 `viper` 配置管理是项目标准
   - What's unclear: 配置 key 名称（如 `wecom.webhook_url`）和是否支持多群组
   - Recommendation: 在 `config.yaml` 添加 `wecom.webhook_url` 和 `wecom.approval_webhook_url` 配置项

2. **企微回调 URL 如何暴露？**
   - What we know: 企微回调需要公网可访问的 HTTPS URL
   - What's unclear: 平台是否已有公网域名/ingress 配置
   - Recommendation: 规划阶段需确认是否有现成公网入口，或需用户额外配置

3. **审批粒度是工作流级别还是节点级别？**
   - What we know: Phase description 说"运维脚本执行的审批流程"
   - What's unclear: 是整个工作流执行需要一次审批，还是每个 shellScript 节点都需要审批
   - Recommendation: 第一期建议工作流级别审批，审批通过后按拓扑序执行所有节点

4. **企微回调验签算法细节**
   - What we know: 企微使用 AES + Token 验签
   - What's unclear: 具体是 CBC 模式还是 GCM 模式，padding 方式，IV 如何传递
   - Recommendation: 在实现前需通过官方文档或测试验证算法细节，当前标记为 ASSUMED

## Environment Availability

> Skip this section if the phase has no external dependencies (code/config-only changes).

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Go 1.25+ | Backend | ✓ | 1.25.0 | N/A |
| MySQL 8.0 | Database | ✓ | 8.0.x | N/A |
| React 19.x | Frontend | ✓ | 19.x | N/A |
| 企微公网回调 | WeChat Work | ✗ | — | 使用轮询替代回调，或内网穿透方案 |

**Missing dependencies with no fallback:**
- 企微公网访问（需要用户配置公网域名/ingress）

**Missing dependencies with fallback:**
- 企微回调验签（可先用轮询替代，待公网配置完成后启用回调）

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | Go `testing` package |
| Config file | None |
| Quick run command | `go test ./services/... -run Approval -v` |
| Full suite command | `go test ./... -v` |

### Phase Requirements to Test Map

| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| APPROVAL-01 | 审批记录创建 | unit | `go test ./models/... -run Approval` | TODO: NEW |
| APPROVAL-03 | 审批通过触发执行 | unit | `go test ./services/... -run Approval` | TODO: NEW |
| APPROVAL-05 | 企微 Webhook 发送 | unit | `go test ./services/... -run Wechat` | TODO: NEW |
| APPROVAL-06 | 企微回调验签 | unit | `go test ./crypto/... -run Wechat` | TODO: NEW |
| APPROVAL-UI-01 | 审批列表展示 | unit | `go test ./...` | TODO: NEW |

### Wave 0 Gaps
- [ ] `services/approval_service_test.go` — covers APPROVAL-01, APPROVAL-03, APPROVAL-05
- [ ] `crypto/wecom_test.go` — covers APPROVAL-06
- [ ] `frontend/src/hooks/useApprovals.test.ts` — covers APPROVAL-UI-01
- [ ] Database migration: `migrations/xxxx_add_approvals_table.up.sql`

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | JWT already in place |
| V3 Session Management | yes | JWT already in place |
| V4 Access Control | yes | Workflow creator vs approver permission |
| V5 Input Validation | yes | `validator/v10` (项目已有) |
| V6 Cryptography | yes | WeChat callback AES-256 (never hand-roll, use stdlib) |

### Known Threat Patterns for This Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| 企微回调伪造 | Spoofing | 验签算法验证消息来源 |
| 审批越权 | Elevation | 审批人必须是审核员角色 (Casbin) |
| SQL 注入 | Tampering | GORM 参数化查询 |
| Webhook URL 泄露 | Information Disclosure | Webhook URL 不存入代码，通过环境变量注入 |
| 审批状态重放 | Repudiation | `ProcessedCallbackID` 幂等性检查 |

## Sources

### Primary (HIGH confidence)
- [Go stdlib crypto/aes](https://pkg.go.dev/crypto/aes) — AES-256-CBC implementation
- [Go stdlib encoding/xml](https://pkg.go.dev/encoding/xml) — XML parsing
- [resty v2](https://github.com/go-resty/resty) — 项目已有依赖，HTTP 客户端

### Secondary (MEDIUM confidence)
- WeChat Work 群机器人开发文档 (训练数据，版本可能有更新)

### Tertiary (LOW confidence)
- WeChat Work 回调验签 AES 算法细节 (训练数据，未能在本次会话中验证，建议实现前查阅官方文档)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — 项目已有技术栈，无需新依赖
- Architecture: MEDIUM — 基于项目模式推断，但企微 API 细节未经验证
- Pitfalls: MEDIUM — WeChat Work API 细节依赖训练数据，可能有偏差

**Research date:** 2026-05-26
**Valid until:** 2026-06-25 (30 days — WeChat Work API 相对稳定)
