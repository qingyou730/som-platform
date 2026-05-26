---
gsd_phase: 35
wave: 1
depends_on: []
files_modified:
  - models/approval.go (NEW)
  - models/workflow.go (ADD requiresApproval field)
  - services/approval_service.go (NEW)
  - services/workflow_execution_service.go (MODIFY StartExecution)
  - controllers/approval_controller.go (NEW)
  - routes/approval_routes.go (NEW)
  - routes/router.go (MODIFY Setup)
  - config/config.go (ADD WeComConfig)
  - config.yaml (ADD wecom config)
  - crypto/wecom.go (NEW)
  - frontend/src/types/approval.ts (NEW)
  - frontend/src/api/approval.ts (NEW)
  - frontend/src/hooks/useApprovals.ts (NEW)
  - frontend/src/pages/ApprovalList.tsx (NEW)
  - frontend/src/App.tsx (MODIFY routes)
autonomous: false
---

## Phase 35: 审批工作流后端 + 前端

### Goal
实现审批工作流：运维脚本执行需审批、企微 Webhook 通知、审批状态追踪、审批通过后触发执行。

### must_haves
1. Approval 模型含 status/requesterId/approverId/ExecutionID
2. Workflow.RequiresApproval 字段控制是否需要审批
3. POST /api/v1/approvals/:id/approve 批准并触发执行
4. POST /api/v1/approvals/:id/reject 拒绝
5. POST /api/v1/webhooks/workweixin/approval 企微回调验签并更新状态
6. 企微群机器人发送审批请求（Markdown 格式）
7. 前端审批列表页面（状态筛选、申请人/审批人筛选）
8. 审批详情抽屉 + 批准/拒绝操作按钮
9. 审批通过后触发工作流执行

---

## Wave A: 数据模型层 + 配置层 (并行)

### Task 35.A.1: 创建 Approval 模型
- **action**: 创建 `models/approval.go`，定义 ApprovalStatus 枚举（pending/approved/rejected）、ApprovalType 枚举、Approval 结构体（GORM model，字段：ID/ExecutionID/WorkflowID/Status/RequesterID/ApproverID/ApprovalReason/WechatMsgID/CreatedAt/UpdatedAt），TableName 返回 "approvals"
- **read_first**: models/workflow_execution.go, models/user_approval.go
- **acceptance_criteria**:
  - ApprovalStatus 类型别名为 string，const 定义 Pending/Approved/Rejected 三个值
  - Approval struct 有 GORM primaryKey 的 ID 字段
  - ExecutionID 字段有 uniqueIndex
  - ApproverID 为 *uint（可空）
  - TableName() 返回 "approvals"

### Task 35.A.2: Workflow 模型添加 RequiresApproval 字段
- **action**: 在 models/workflow.go 的 Workflow 结构体添加 `RequiresApproval bool gorm:"default:false" json:"requiresApproval"` 字段
- **read_first**: models/workflow.go
- **acceptance_criteria**:
  - Workflow struct 新增 RequiresApproval 字段
  - 字段有默认值 false
  - JSON tag 为 requiresApproval

### Task 35.A.3: 添加 WeCom 配置结构
- **action**: 在 config/config.go 添加 WeComConfig 结构体（WebhookURL/Token/EncodingAESKey 字段），在 Config 结构体添加 WeCom WeComConfig 字段
- **read_first**: config/config.go
- **acceptance_criteria**:
  - WeComConfig 结构体有 WebhookURL、Token、EncodingAESKey 字段
  - Config 结构体新增 WeCom WeComConfig 字段
  - config.yaml 添加 wecom:webhook_url/wecom:token/wecom:encoding_aes_key 配置项（值可为空字符串占位）

### Task 35.A.4: 创建企微回调验签包
- **action**: 创建 crypto/wecom.go，实现 VerifyCallback（验证 msg_signature/timestamp/nonce/encrypt 参数，使用 token+timestamp+nonce+encrypt 排序后 SHA256 比对）、DecryptCallback（AES-256-CBC 解密，使用 PKCS7 padding）
- **read_first**: crypto 目录不存在则新建，参考 Go stdlib crypto/aes
- **acceptance_criteria**:
  - crypto/wecom.go 文件存在
  - VerifyCallback 函数接收 (token, encodingAESKey, msgSignature, timestamp, nonce, encrypt string) 返回 (string, error)
  - DecryptCallback 函数接收 (encodingAESKey, encrypted string) 返回 (string, error)
  - 使用标准库 crypto/aes，不引入第三方依赖

---

## Wave B: 后端服务层 + 路由层

### Task 35.B.1: 创建 ApprovalService
- **action**: 创建 services/approval_service.go，NewApprovalService(db, wecomWebhookURL, platformURL)、SendApprovalRequest(approval) 方法（加载 execution+workflow+requester 信息，POST markdown 消息到企微 webhook）、SendApprovalResult(executionID uint, approved bool, approverName string) 方法
- **read_first**: services/workflow_execution_service.go, models/approval.go
- **depends_on**: [35.A.1]
- **acceptance_criteria**:
  - ApprovalService 结构体有 db/wecomWebhookURL/platformURL 字段
  - SendApprovalRequest 发送 POST 请求到 s.wecomWebhookURL
  - 消息格式为 markdown，content 包含工作流名/执行人/时间/[立即审批]链接
  - 使用 resty/v2 发送请求（项目已有依赖）

### Task 35.B.2: 创建 ApprovalController
- **action**: 创建 controllers/approval_controller.go，List（GET /api/v1/approvals，参数 status/requesterId/approverId，支持分页）、Get（GET /api/v1/approvals/:id）、Approve（POST /api/v1/approvals/:id/approve，body 有 reason）、Reject（POST /api/v1/approvals/:id/reject，body 有 reason）、WeComCallback（POST /api/v1/webhooks/workweixin/approval，验签后更新审批状态）
- **read_first**: controllers/workflow_execution_controller.go, models/approval.go
- **depends_on**: [35.A.1]
- **acceptance_criteria**:
  - ApprovalController 结构体有 svc *ApprovalService 字段
  - NewApprovalController 函数返回 *ApprovalController
  - List 方法返回 {list, total} 格式
  - Approve/Reject 方法需要 JWT 认证获取 userId
  - WeComCallback 方法调用 crypto/wecom.VerifyCallback 验签

### Task 35.B.3: 创建审批路由
- **action**: 创建 routes/approval_routes.go，RegisterApprovalRoutes(rg *gin.RouterGroup, jwtMW *jwt.GinJWTMiddleware, ctrl *ApprovalController)，注册 GET /approvals、GET /approvals/:id、POST /approvals/:id/approve、POST /approvals/:id/reject、POST /webhooks/workweixin/approval
- **read_first**: routes/workflow_routes.go
- **depends_on**: [35.B.2]
- **acceptance_criteria**:
  - approval_routes.go 文件存在
  - RegisterApprovalRoutes 函数签名正确
  - 企微回调路由不使用 jwtMW（公网回调无需 JWT）

### Task 35.B.4: 注册 ApprovalService 和 ApprovalController
- **action**: 在 routes/router.go 的 Setup 函数中，初始化 ApprovalService（使用 cfg.WeCom.WebhookURL 和 cfg.WeCom.PlatformURL）和 ApprovalController，调用 RegisterApprovalRoutes
- **read_first**: routes/router.go
- **depends_on**: [35.B.3, 35.A.3]
- **acceptance_criteria**:
  - 在 v1 group 内初始化 ApprovalService
  - 调用 RegisterApprovalRoutes(v1, jwtMiddleware, approvalCtrl)

---

## Wave C: 集成执行入口

### Task 35.C.1: 修改 StartExecution 支持审批流程
- **action**: 修改 services/workflow_execution_service.go 的 ExecuteWorkflow，在创建 execution 后检查 workflow.RequiresApproval：若为 true，创建 Approval 记录（Status=pending），调用 approvalService.SendApprovalRequest 发送企微通知，返回 pending_approval 状态而不执行；若为 false，继续原有执行逻辑
- **read_first**: services/workflow_execution_service.go, models/approval.go, models/workflow.go
- **depends_on**: [35.B.1, 35.A.2]
- **acceptance_criteria**:
  - WorkflowExecutionResponse 新增 ApprovalStatus 字段
  - 当 workflow.RequiresApproval=true 时，execution 状态保持 pending
  - 创建 Approval 记录，Status=pending
  - 调用 approvalService.SendApprovalRequest 异步发送企微通知
  - 审批通过后能触发 ExecuteWorkflow 执行

### Task 35.C.2: 实现审批通过后触发执行
- **action**: 在 ApprovalController.Approve 方法中，更新 Approval.Status=approved 后，调用 workflowExecSvc.ExecuteWorkflow(context.Background(), approval.WorkflowID, approval.ApproverID, logCallback) 触发执行
- **read_first**: services/workflow_execution_service.go (ExecuteWorkflow 方法), controllers/approval_controller.go
- **depends_on**: [35.B.2, 35.C.1]
- **acceptance_criteria**:
  - 审批通过后 WorkflowExecution 创建新记录并执行
  - 不复用原有的 pending execution

---

## Wave D: 前端审批界面

### Task 35.D.1: 创建审批类型定义
- **action**: 创建 frontend/src/types/approval.ts，定义 ApprovalStatus enum ('pending'|'approved'|'rejected')、Approval 接口（id/executionId/workflowId/status/requesterId/approverId/approvalReason/createdAt/updatedAt）、ApprovalListItem 接口、ApprovalDetailResponse 接口
- **read_first**: frontend/src/types/workflow.ts
- **depends_on**: [35.A.1]
- **acceptance_criteria**:
  - 文件存在 frontend/src/types/approval.ts
  - ApprovalStatus 类型定义与后端一致
  - Approval 接口包含所有必要字段

### Task 35.D.2: 创建审批 API 客户端
- **action**: 创建 frontend/src/api/approval.ts，导出 approvalApi 对象，包含 list(params: {status?, requesterId?, approverId?, page?, pageSize?})、get(id)、approve(id, reason)、reject(id, reason) 方法
- **read_first**: frontend/src/api/workflow.ts
- **depends_on**: [35.D.1]
- **acceptance_criteria**:
  - approvalApi.list 发送 GET /api/v1/approvals
  - approvalApi.approve 发送 POST /api/v1/approvals/:id/approve
  - 使用 apiClient（已存在的 axios 实例）

### Task 35.D.3: 创建 useApprovals Hook
- **action**: 创建 frontend/src/hooks/useApprovals.ts，导出 useApprovals(status?: ApprovalStatus) 查询 hook、useApproveExecution() mutation hook、useRejectExecution() mutation hook（invalidate queries: ['approvals', 'executions']）
- **read_first**: frontend/src/hooks/usePendingUsers.ts（参考现有 hooks 模式）
- **depends_on**: [35.D.2]
- **acceptance_criteria**:
  - useApprovals 使用 useQuery，queryKey 为 ['approvals', status]
  - useApproveExecution/useRejectExecution 使用 useMutation
  - onSuccess 中 invalidateQueries(['approvals'])
  - onSuccess 中 invalidateQueries(['executions'])

### Task 35.D.4: 创建审批列表页面
- **action**: 创建 frontend/src/pages/ApprovalList.tsx，使用 Ant Design Table 展示审批列表，列：工作流名/执行人/状态/申请时间/操作；状态筛选（Select: 全部/待审批/已批准/已拒绝）；申请人/审批人筛选（Input）；操作列：批准/拒绝按钮（仅待审批显示）
- **read_first**: frontend/src/pages/WorkflowList.tsx（参考列表页面模式）
- **depends_on**: [35.D.3]
- **acceptance_criteria**:
  - 使用 Ant Design Table 组件
  - 状态筛选使用 Select，选项：全部/待审批/已批准/已拒绝
  - 操作列：record.status === 'pending' 时显示批准/拒绝按钮
  - 使用 useApprovals hook 获取数据

### Task 35.D.5: 添加审批详情抽屉
- **action**: 在 ApprovalList.tsx 添加 Drawer 组件，点击审批记录行展开详情抽屉，显示：工作流名称/执行人/审批状态/申请时间/审批理由/审批人/审批时间；底部有批准/拒绝按钮（仅待审批时显示）
- **read_first**: frontend/src/pages/WorkflowList.tsx（参考 Drawer 使用模式）
- **depends_on**: [35.D.4]
- **acceptance_criteria**:
  - 点击表格行打开 Drawer
  - 抽屉宽度 480px
  - 包含审批操作的表单（理由输入框）
  - 批准/拒绝按钮在抽屉底部

### Task 35.D.6: 添加审批路由
- **action**: 在 frontend/src/App.tsx 添加路由：path='/approvals' element={ApprovalListPage}；在菜单配置中添加审批菜单项
- **read_first**: frontend/src/App.tsx, frontend/src/pages/WorkflowList.tsx
- **depends_on**: [35.D.4]
- **acceptance_criteria**:
  - /approvals 路由指向 ApprovalListPage
  - 菜单中有审批入口（审批管理）
