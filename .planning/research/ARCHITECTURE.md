# Architecture Research: v1.4 用户管理 UI 改进

**Domain:** 运维平台用户管理与审批增强
**Project:** SOM-Platform
**Milestone:** v1.4 用户管理 UI 改进
**Researched:** 2026-04-29
**Confidence:** HIGH

---

## Executive Summary

v1.4 在现有 v1.3 用户注册审批流程基础上进行 UI 增强，核心目标是扩展用户列表（展示所有用户而非仅待审批）、增加角色授权弹窗、以及展示审批历史。现有架构已具备完善的 JWT 认证、Casbin RBAC 权限控制、Refresh Token 轮换、UserApprovalRecord 审计日志等基础设施，仅需扩展前端页面和少量后端 API。

**关键发现：**
1. `UserApprovalRecord` 表已存在且记录审批历史（approve/reject），但缺少查询接口
2. `UserService.List()` 已支持 status 过滤参数，前端可直接复用
3. `AssignRoleWithCacheInvalidation()` 已实现角色分配 + Casbin 缓存失效
4. 缺少角色列表 API 端点，角色授权弹窗需要此接口
5. 缺少审批历史查询接口（按 userId 查询 UserApprovalRecord + Admin 信息）

---

## 现有架构分析

### 后端组件关系

```
routes/user.go
    ├── GET  /users              → UserController.List()      ← 已支持 status 过滤
    ├── GET  /users/:id         → UserController.GetByID()
    ├── PUT  /users/:id         → UserController.Update()
    ├── DELETE /users/:id       → UserController.Delete()
    ├── POST /users/assign-role → UserController.AssignRole()
    │
    ├── GET  /pending-users     → UserController.GetPendingUsers() ← 仅返回 pending
    ├── POST /pending-users/:id/approve → UserController.ApproveUser()
    └── POST /pending-users/:id/reject  → UserController.RejectUser()

services/user_service.go
    ├── List(page, pageSize, status)              ← 支持 status 过滤
    ├── ListPendingUsers()                        ← 仅返回 pending
    ├── GetByID(id)                               ← 预加载 Role
    ├── ApproveUser(userID, adminID)              ← 事务: 更新status + 创建审批记录
    ├── RejectUser(userID, adminID, reason)       ← 事务: 更新status + 创建审批记录
    └── AssignRoleWithCacheInvalidation(userID, roleID) ← 角色分配 + Casbin缓存失效
```

### 数据模型

**models/user.go**
```go
type User struct {
    ID        uint           `gorm:"primaryKey" json:"id"`
    Email     string         `gorm:"uniqueIndex" json:"email"`
    Username  string         `gorm:"not null" json:"username"`
    Password  string         `gorm:"not null" json:"-"`
    RoleID    uint           `gorm:"index" json:"roleId"`
    Role      Role           `gorm:"foreignKey:RoleID" json:"role"`    // 预加载
    Status    UserStatus     `json:"status"`   // pending/approved/rejected
    CreatedAt time.Time      `json:"createdAt"`
    UpdatedAt time.Time      `json:"updatedAt"`
}
```

**models/user_approval.go**
```go
type UserApprovalRecord struct {
    ID        uint      `gorm:"primaryKey" json:"id"`
    UserID    uint      `gorm:"index" json:"userId"`
    Action    string    `json:"action"`      // "approve" or "reject"
    Reason    string    `json:"reason"`      // 拒绝原因
    AdminID   uint      `gorm:"index" json:"adminId"`
    CreatedAt time.Time `json:"createdAt"`
}
```

**models/role.go**
```go
type Role struct {
    ID          uint           `gorm:"primaryKey" json:"id"`
    Name        string         `gorm:"uniqueIndex" json:"name"`
    Description string         `json:"description"`
    CreatedAt   time.Time      `json:"createdAt"`
    UpdatedAt   time.Time      `json:"updatedAt"`
}
```

### 前端架构

```
frontend/src/
├── pages/Operations/
│   └── PendingUsersPage.tsx    ← 待扩展为完整用户列表
├── hooks/
│   └── usePendingUsers.ts     ← 需扩展为 useUsers
├── stores/
│   └── authStore.ts           ← Zustand auth 状态
└── api/client.ts              ← Axios + TanStack Query 集成
```

---

## v1.4 扩展点分析

### 1. 用户列表扩展（PendingUsersPage → UsersPage）

**现状：** `PendingUsersPage.tsx` 仅展示 `status=pending` 用户

**目标：** 展示所有用户，支持状态过滤 tabs

**Backend 变更：**
- 现有 `GET /users?status=` 已支持，无需新增端点
- 需新增 `GET /users/:id/approval-records` 查询审批历史

**Frontend 变更：**
- 重命名 `PendingUsersPage.tsx` 为 `UsersPage.tsx` 或新增 `UsersPage.tsx`
- 使用 `useUsers(status)` hook，支持 `?status=` 参数
- 路由改为 `/operations/users`

**Data Flow:**
```
Frontend: UsersPage(status) → GET /users?status=pending
Backend:  UserController.List() → UserService.List() → GORM Where(status)
```

### 2. 角色授权弹窗

**需求：** 每个用户行有"授权角色"按钮，点击弹窗选择角色

**Backend 变更：**
- 新增 `GET /roles` 端点返回所有角色（Role 模型已存在）
- 现有 `POST /users/assign-role` 已实现角色分配

**Frontend 变更：**
- 新增 `RoleAssignmentModal.tsx` 组件
- 新增 `useRoles` hook 获取角色列表
- 新增 `useAssignRole` mutation 更新用户角色

**Data Flow:**
```
Frontend: 点击"授权角色" → 打开 RoleAssignmentModal
                                    ↓
                              useRoles() 获取角色列表
                                    ↓
                         用户选择角色后 useAssignRole() 提交
                                    ↓
Backend: POST /users/assign-role { userId, roleId }
              ↓
        UserService.AssignRoleWithCacheInvalidation()
              ↓
        GORM Update + CasbinSvc.InvalidateCache()
```

**RoleAssignmentModal 设计：**
```tsx
interface RoleAssignmentModalProps {
  user: User;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;  // 刷新用户列表
}

// 使用 Ant Design Modal + Select
// - 当前角色显示为默认值
// - 提交时调用 POST /users/assign-role
```

### 3. 审批历史展示

**现状：** `ApproveUser()` 和 `RejectUser()` 已创建 `UserApprovalRecord`，但无查询接口

**需求：** 用户行展示审批时间/审批人，点击展开显示历史

**Backend 变更：**
- 新增 `GET /users/:id/approval-records` 返回该用户的审批历史
- 需要 JOIN UserApprovalRecord + User 获取审批人名字

**审批历史数据结构：**
```go
type ApprovalRecordWithAdmin struct {
    ID        uint      `json:"id"`
    UserID    uint      `json:"userId"`
    Action    string    `json:"action"`
    Reason    string    `json:"reason"`
    AdminID   uint      `json:"adminId"`
    AdminName string    `json:"adminName"`    // JOIN User 表获取审批人名字
    CreatedAt time.Time `json:"createdAt"`
}
```

**Frontend 变更：**
- 用户 Table 新增"状态"列（Ant Design Tag: approved=green, rejected=red, pending=yellow）
- 新增 `ApprovalHistoryDrawer.tsx` 展示审批详情
- 新增 `useApprovalHistory(userId)` hook

**Data Flow:**
```
Frontend: 点击用户行"审批历史"
              ↓
    useApprovalHistory(userId) → GET /users/:id/approval-records
              ↓
    返回 [{ action, reason, adminName, createdAt }, ...]
              ↓
    渲染到 Drawer 中
```

### 4. 菜单入口变更

**现状：** MainLayout.tsx 硬编码 `pending-users` 路由

**变更：**
- 将 `/operations/pending-users` 改为 `/operations/users`
- 或者保留 `/operations/pending-users` 但指向新的 UsersPage

---

## 新增 API 端点

| 端点 | 方法 | 说明 | 权限 |
|------|------|------|------|
| `/roles` | GET | 获取所有角色列表 | admin |
| `/users/:id/approval-records` | GET | 获取用户审批历史 | admin |

**角色列表响应示例：**
```json
{
  "code": 0,
  "message": "success",
  "data": [
    { "id": 1, "name": "admin", "description": "管理员" },
    { "id": 2, "name": "operator", "description": "运维人员" },
    { "id": 3, "name": "viewer", "description": "只读用户" }
  ]
}
```

**审批历史响应示例：**
```json
{
  "code": 0,
  "message": "success",
  "data": [
    {
      "id": 1,
      "userId": 5,
      "action": "approve",
      "reason": "",
      "adminId": 1,
      "adminName": "admin",
      "createdAt": "2026-04-28T10:00:00Z"
    },
    {
      "id": 2,
      "userId": 5,
      "action": "reject",
      "reason": "测试拒绝",
      "adminId": 1,
      "adminName": "admin",
      "createdAt": "2026-04-28T09:00:00Z"
    }
  ]
}
```

---

## 组件清单

### 新增组件

| 组件 | 位置 | 说明 |
|------|------|------|
| `RoleAssignmentModal.tsx` | `frontend/src/components/` | 角色授权弹窗 |
| `ApprovalHistoryDrawer.tsx` | `frontend/src/components/` | 审批历史抽屉 |
| `StatusTag.tsx` | `frontend/src/components/` | 状态标签组件 |
| `useRoles.ts` | `frontend/src/hooks/` | 获取角色列表 |
| `useAssignRole.ts` | `frontend/src/hooks/` | 分配角色 mutation |
| `useApprovalHistory.ts` | `frontend/src/hooks/` | 获取审批历史 |
| `useUsers.ts` | `frontend/src/hooks/` | 获取用户列表（扩展自 usePendingUsers） |

### 修改组件

| 组件 | 变更 |
|------|------|
| `PendingUsersPage.tsx` | 重构为 UsersPage，支持全部用户 + 状态过滤 |
| `MainLayout.tsx` | 菜单项 `/operations/pending-users` 改为 `/operations/users` |
| `App.tsx` | 路由 `/operations/pending-users` 改为 `/operations/users` |

---

## 数据库变更

**无需数据库迁移。**

`UserApprovalRecord` 表已在 v1.3 创建，用于记录每次审批操作。v1.4 只需新增查询接口，无需表结构变更。

---

## 建议构建顺序

### Phase 1: 后端 API 扩展
1. 新增 `RoleService.ListAll()` 和 `GET /roles` 端点
2. 新增 `UserService.GetApprovalRecords(userID)` 和 `GET /users/:id/approval-records` 端点

**理由：** 后端 API 先行，前端开发依赖这些接口进行调试

### Phase 2: 前端 Hooks
1. 实现 `useRoles()` hook
2. 实现 `useApprovalHistory(userId)` hook
3. 扩展 `useUsers()` 支持 `status` 参数（当前 `usePendingUsers` 仅服务 pending 用户）

**理由：** Hooks 是连接 API 和组件的桥梁

### Phase 3: UI 组件
1. `StatusTag.tsx` - 状态标签（green/red/yellow）
2. `RoleAssignmentModal.tsx` - 角色授权弹窗
3. `ApprovalHistoryDrawer.tsx` - 审批历史抽屉

**理由：** 通用组件，可在多个页面复用

### Phase 4: 用户列表页面
1. 重构 `PendingUsersPage.tsx` → `UsersPage.tsx`
2. Table 列：ID/Email/用户名/角色/状态/注册时间/操作
3. 状态过滤 tabs：全部 / 待审批 / 已通过 / 已拒绝
4. 操作列：根据状态显示不同按钮

**理由：** 主体页面，其他组件在此整合

### Phase 5: 路由和菜单
1. 更新 `App.tsx` 路由配置
2. 更新 `MainLayout.tsx` 菜单配置
3. 权限控制：Casbin 策略 `/api/v1/users` GET 需 admin 角色（已存在）

---

## 关键集成点

### 1. TanStack Query 缓存策略
```typescript
// 角色列表：很少变化，可长时间缓存
useQuery({
  queryKey: ['roles'],
  queryFn: () => apiClient.get('/roles'),
  staleTime: Infinity,  // 角色列表几乎不变
});

// 用户列表：根据 status 缓存
useQuery({
  queryKey: ['users', status],
  queryFn: () => apiClient.get('/users', { params: { status } }),
});

// 审批历史：按 userId 缓存
useQuery({
  queryKey: ['approval-records', userId],
  queryFn: () => apiClient.get(`/users/${userId}/approval-records`),
});
```

### 2. 角色变更后的缓存失效
```typescript
// useAssignRole 成功后刷新用户列表
const useAssignRole = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, roleId }) =>
      apiClient.post('/users/assign-role', { userId, roleId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });
};
```

### 3. Ant Design Table 行展开
```tsx
<Table
  expandable={{
    expandedRowRender: (record) => (
      <ApprovalHistoryDrawer userId={record.id} />
    ),
  }}
/>
```

---

## 风险与注意事项

### 1. 审批历史与用户状态同步
**问题：** `UserApprovalRecord` 记录的是每次审批操作，但用户 `status` 字段也会变化
**设计决策：** 审批历史展示每次操作记录（可有多条），用户当前状态以 `User.status` 为准

### 2. 角色分配权限控制
**现状：** Casbin 策略已包含 `/users/assign-role` 为 admin 专属
**确认：** 无需额外权限控制

### 3. 审批历史是否需要分页
**决策：** 审批历史通常较少（用户生命周期内审批次数有限），暂不分页，直接返回列表

### 4. 前端状态管理
**决策：** 使用 TanStack Query 管理所有远程数据，Zustand authStore 保持不变
**理由：** 与现有模式一致，减少复杂度

---

## Sources

**Confidence Level:** HIGH (verified against existing codebase patterns)

- `models/user_approval.go` — UserApprovalRecord 数据模型
- `models/user.go` — User 数据模型和 UserStatus 枚举
- `models/role.go` — Role 数据模型
- `services/user_service.go` — List/ApproveUser/RejectUser/AssignRoleWithCacheInvalidation 实现
- `controllers/user_controller.go` — API handlers
- `routes/user.go` — 路由定义（含 Casbin 权限）
- `services/casbin_service.go` — RBAC 策略和缓存失效机制
- `frontend/src/pages/Operations/PendingUsersPage.tsx` — 现有审批页面实现
- `frontend/src/hooks/usePendingUsers.ts` — 现有 hooks 实现
- `frontend/src/layouts/MainLayout.tsx` — 菜单结构
- `frontend/src/types/index.ts` — User/Role 类型定义
- `frontend/src/api/client.ts` — Axios 配置

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Backend API | HIGH | UserService 已有 List(status) 和完整的审批流程 |
| Data Model | HIGH | UserApprovalRecord 已存在，无需新增表 |
| Frontend Patterns | HIGH | 使用现有 TanStack Query + Ant Design 模式 |
| Integration | HIGH | AssignRoleWithCacheInvalidation 已验证 |
| Build Order | MEDIUM | 建议顺序基于依赖分析，实际可能调整 |

---

## Gaps to Address

1. **邮件通知：** 审批通过/拒绝后发送邮件（已在 v1.4 Out of Scope，延期至后续版本）
2. **批量角色分配：** 一次为多个用户分配角色（延期至后续版本）
3. **LDAP 集成：** LDAP 认证（延期至后续版本）

*Architecture research for: v1.4 用户管理 UI 改进*
*Researched: 2026-04-29*
