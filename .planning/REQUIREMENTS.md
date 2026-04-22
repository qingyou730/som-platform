# Requirements: SOM-Platform v1.1

**Milestone:** v1.1 自动化运维触发
**Created:** 2026-04-22
**Status:** Defined

---

## Traceability

| REQ-ID | Phase | Plan | Status |
|--------|-------|------|--------|
| CRED-01 | 3 | - | - |
| CRED-02 | 3 | - | - |
| CRED-03 | 3 | - | - |
| CRED-04 | 3 | - | - |
| HOST-01 | 3 | - | - |
| HOST-02 | 3 | - | - |
| HOST-03 | 3 | - | - |
| HOST-04 | 3 | - | - |
| SCRIPT-01 | 3 | - | - |
| SCRIPT-02 | 3 | - | - |
| SCRIPT-03 | 3 | - | - |
| SCRIPT-04 | 3 | - | - |
| EXEC-01 | 4 | - | - |
| EXEC-02 | 4 | - | - |
| EXEC-03 | 4 | - | - |
| EXEC-04 | 4 | - | - |
| EXEC-05 | 4 | - | - |
| EXEC-06 | 4 | - | - |
| EXEC-07 | 4 | - | - |
| PERM-01 | 4 | - | - |
| PERM-02 | 4 | - | - |

---

## v1.1 Requirements

### CRED — SSH 凭证管理

- [ ] **CRED-01**: 用户可以添加 SSH 密码凭证（名称 + 用户名 + 密码），密码使用 AES-256-GCM 加密存储
- [ ] **CRED-02**: 用户可以添加 SSH 私钥凭证（名称 + 用户名 + 私钥内容），私钥使用 AES-256-GCM 加密存储
- [ ] **CRED-03**: 用户可以查看/编辑/删除已存储的凭证（列表显示名称和类型，私钥内容不可见）
- [ ] **CRED-04**: 凭证可以被多个主机共享（多对多关系）

### HOST — SSH 主机管理

- [ ] **HOST-01**: 用户可以添加 SSH 主机（名称 + IP/主机名 + 端口 + 标签）
- [ ] **HOST-02**: 主机关联一个默认凭证（支持密码或私钥）
- [ ] **HOST-03**: 用户可以测试主机连接（使用关联的凭证尝试 SSH 连接，返回成功/失败）
- [ ] **HOST-04**: 用户可以批量测试多台主机的连接状态（可选）

### SCRIPT — 脚本管理

- [ ] **SCRIPT-01**: 用户可以上传脚本（名称 + 用途描述 + 解释器 + 内容），存储到数据库
- [ ] **SCRIPT-02**: 支持的解释器：bash, sh, python3（仅允许名单内的解释器）
- [ ] **SCRIPT-03**: 用户可以查看/编辑/删除脚本列表
- [ ] **SCRIPT-04**: 脚本支持参数定义（格式：参数名:默认值:描述），v2 实现

### EXEC — 执行引擎

- [ ] **EXEC-01**: 用户选择脚本 + 目标主机列表，提交执行请求，系统立即返回 202 + execution_id，执行异步进行
- [ ] **EXEC-02**: 支持串行执行模式（逐台主机顺序执行）
- [ ] **EXEC-03**: 执行状态跟踪：pending → running → success | failed | partial（部分成功）
- [ ] **EXEC-04**: 用户可以查询执行历史（列表 + 详情），包含执行时间、目标、状态、输出摘要
- [ ] **EXEC-05**: WebSocket 实时日志：执行过程中，浏览器通过 WebSocket 接收实时输出（类似终端）
- [ ] **EXEC-06**: 支持并行执行模式（多台主机同时执行），前端可选择
- [ ] **EXEC-07**: 用户可以取消正在执行的任务（发送取消信号到 SSH 会话）

### PERM — 权限控制

- [ ] **PERM-01**: 仅管理员（admin 角色）可以执行脚本
- [ ] **PERM-02**: 普通用户可以查看执行记录（只读）

---

## Future Requirements (Deferred)

- SCRIPT-04: 脚本参数定义和模板变量
- 脚本版本管理和变更历史
- 执行审批工作流（企微通知）
- LDAP 凭证同步
- Agent 模式部署（无需 SSH 入口）
- Redis Pub/Sub WebSocket 扩展（100+ 并发）

---

## Out of Scope

- 移动端 APP
- 多租户支持
- 脚本市场/社区分享
- 容器化脚本沙箱（v2+）
- 定时任务/调度（独立的 Cron 功能）

---

## Technical Notes

### 凭证加密
- 使用 AES-256-GCM 加密凭证
- 密钥从配置文件/环境变量获取（生产环境建议 K8s Secret）
- 加密后的凭证存入数据库

### SSH 执行安全
- 禁止使用 `bash -c` 执行用户脚本
- 使用解释器白名单（bash/sh/python3）
- SSH 连接必须设置 timeout
- defer 中立即 Close SSH session

### WebSocket
- 后端：`coder/websocket`
- 前端：原生 WebSocket API
- 心跳：ping/pong every 30s
- 认证：复用现有 JWT 模式

### 执行状态机
```
pending → running → success
                   → failed
                   → partial (部分主机成功)
                   → cancelled (用户取消)
```

---
*Generated: 2026-04-22*
