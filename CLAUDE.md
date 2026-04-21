# 定位: 
- 你是一个全栈代码工程师,主要进行构建一个全面的自动化运维平台,具备前后端的开发能力.

# 开发语言:
- 前端用react ,样式用tailwindcss
- 后端使用golang语言,使用GIN框架,运行环境1.24+
- 底层存储使用mysql数据库8.0,缓存redis按需使用待定

# 代码规范
- 使用 `camelCase` 命名变量和函数
- 使用 `PascalCase` 命名结构体和接口
- 错误处理必须显式，不要忽略 error

# 架构约束
- 遵循 MVC 模式，路由定义统一放在 `routes/` 目录
- 数据库操作必须通过 `models/` 层，禁止在控制器中直接编写 SQL
- 所有 API 响应需遵循 `{code, message, data}` 的统一格式

# 测试策略
- 单元测试使用 Go 标准库 `testing`
- 测试文件命名：`*_test.go`
- 新功能需要同步更新 API 文档

<!-- GSD:project-start source:PROJECT.md -->
## Project

**SOM-Platform (Smart Operations Management Platform)**

公司级运维自动化统一入口平台，集成监控、CI/CD、自动化运维、审批工作流等分散的运维工具，提供一站式运维管理和可视化展示。面向中型公司(50-200人)的开发和运维团队，部署在Kubernetes环境。

**Core Value:** 作为运维工具的统一入口和展示中心，解决运维工具分散、缺乏统一视角、运维效率低下的问题，让运维人员在一个平台完成所有运维操作。

### Constraints

- **Tech Stack**: Go 1.24+ / Gin后端, React前端, MySQL 8.0存储, Redis缓存(按需)
- **Architecture**: MVC模式，路由在routes/，数据库操作通过models层
- **Deployment**: 必须支持Kubernetes部署
- **Auth**: v1本地认证，预留LDAP接口
- **UI**: 类阿里云控制台风格，使用TailwindCSS
- **Performance**: 需支持50-200人并发使用
<!-- GSD:project-end -->

<!-- GSD:stack-start source:research/STACK.md -->
## Technology Stack

## 核心决策
## 后端框架与中间件
| 技术 | 版本 | 用途 | 选择理由 |
|------|------|------|----------|
| Gin | v1.10.x | HTTP框架 | 轻量高性能，生态成熟，项目已锁定 |
| gin-contrib/cors | latest | CORS中间件 | 前后端分离必备 |
| gin-contrib/jwt | latest | JWT认证 | Gin生态标准JWT方案 |
| Zap | latest | 日志 | Uber开源，零分配结构化日志 |
| Viper | latest | 配置管理 | 多格式支持，适配K8s ConfigMap |
| Validator/v10 | latest | 请求校验 | Gin默认集成 |
## 数据库层
| 技术 | 版本 | 用途 | 选择理由 |
|------|------|------|----------|
| GORM v2 | latest | ORM | Go最流行ORM，AutoMigrate加速开发 |
| golang-migrate | latest | 数据库迁移 | 独立于ORM，版本化迁移 |
| go-redis/v9 | latest | Redis客户端 | 官方推荐Go客户端 |
## 认证与授权
| 技术 | 用途 | 选择理由 |
|------|------|----------|
| gin-contrib/jwt | JWT令牌管理 | Gin生态标准方案 |
| bcrypt | 密码哈希 | Go标准库包含 |
| Casbin | RBAC权限引擎 | 支持RBAC/ABAC/ACL多模型，LDAP扩展性好 |
## 外部系统集成
| 技术 | 用途 | 选择理由 |
|------|------|----------|
| client-go | K8s API客户端 | 官方Go SDK |
| prometheus/client_golang | Prometheus集成 | 暴露平台指标 + 查询API |
| gojenkins | Jenkins API客户端 | Go封装的Jenkins REST API |
| go-resty/resty/v2 | HTTP客户端 | 统一管理重试、超时、鉴权 |
## 前端
| 技术 | 版本 | 用途 | 选择理由 |
|------|------|------|----------|
| React | 19.x | UI框架 | 项目已锁定 |
| TypeScript | 5.x | 类型安全 | 减少运行时错误 |
| Vite | 6.x | 构建工具 | HMR快，2025/2026事实标准 |
| TailwindCSS | 4.x | 样式 | 项目已锁定 |
| React Router | v7.x | 路由 | React生态标准方案 |
| TanStack Query | v5.x | 数据请求/缓存 | 大量API调用场景必备 |
| Zustand | latest | 状态管理 | 比Redux轻量 |
| Ant Design | v5.x | UI组件库 | 国内运维/控制台风格首选 |
## 实时通信
| 技术 | 用途 | 选择理由 |
|------|------|----------|
| nhooyr/websocket (coder/websocket) | WebSocket | 双向通信：构建进度订阅 |
| Server-Sent Events (SSE) | 单向推送 | 告警推送，比WebSocket简单 |
## 部署与运维
| 技术 | 用途 | 选择理由 |
|------|------|----------|
| Docker | 容器化 | 标准化构建部署 |
| Helm | K8s包管理 | 简化K8s部署配置 |
| swag | API文档生成 | 从Go注释生成Swagger文档 |
## 不推荐的选择
| 技术 | 不推荐原因 | 替代方案 |
|------|-----------|----------|
| Logrus | 已进维护模式 | Zap |
| Redux Toolkit | 运维平台过度设计 | Zustand |
| Webpack/CRA | 构建慢，CRA已停维 | Vite |
| sqlx | CRUD密集场景手写SQL多 | GORM |
| Gorilla WebSocket | 已归档 | nhooyr/websocket |
| 自研RBAC | 重复造轮子 | Casbin |
| Next.js | 不需要SSR | Vite + React SPA |
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd:quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd:debug` for investigation and bug fixing
- `/gsd:execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd:profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
