# 技术栈推荐 — SOM-Platform

**项目:** SOM-Platform (Smart Operations Management Platform)
**研究日期:** 2026-04-21
**整体置信度:** MEDIUM

## 核心决策

项目已锁定: Go 1.24+ / Gin, React, MySQL 8.0, TailwindCSS。以下推荐聚焦于围绕这些核心的具体库选型。

---

## 后端框架与中间件

| 技术 | 版本 | 用途 | 选择理由 |
|------|------|------|----------|
| Gin | v1.10.x | HTTP框架 | 轻量高性能，生态成熟，项目已锁定 |
| gin-contrib/cors | latest | CORS中间件 | 前后端分离必备 |
| gin-contrib/jwt | latest | JWT认证 | Gin生态标准JWT方案 |
| Zap | latest | 日志 | Uber开源，零分配结构化日志 |
| Viper | latest | 配置管理 | 多格式支持，适配K8s ConfigMap |
| Validator/v10 | latest | 请求校验 | Gin默认集成 |

---

## 数据库层

| 技术 | 版本 | 用途 | 选择理由 |
|------|------|------|----------|
| GORM v2 | latest | ORM | Go最流行ORM，AutoMigrate加速开发 |
| golang-migrate | latest | 数据库迁移 | 独立于ORM，版本化迁移 |
| go-redis/v9 | latest | Redis客户端 | 官方推荐Go客户端 |

---

## 认证与授权

| 技术 | 用途 | 选择理由 |
|------|------|----------|
| gin-contrib/jwt | JWT令牌管理 | Gin生态标准方案 |
| bcrypt | 密码哈希 | Go标准库包含 |
| Casbin | RBAC权限引擎 | 支持RBAC/ABAC/ACL多模型，LDAP扩展性好 |

---

## 外部系统集成

| 技术 | 用途 | 选择理由 |
|------|------|----------|
| client-go | K8s API客户端 | 官方Go SDK |
| prometheus/client_golang | Prometheus集成 | 暴露平台指标 + 查询API |
| gojenkins | Jenkins API客户端 | Go封装的Jenkins REST API |
| go-resty/resty/v2 | HTTP客户端 | 统一管理重试、超时、鉴权 |

---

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

**Ant Design vs shadcn/ui:** antd 的 Table/Form/ProComponents 更适合"类阿里云控制台"风格。

---

## 实时通信

| 技术 | 用途 | 选择理由 |
|------|------|----------|
| nhooyr/websocket (coder/websocket) | WebSocket | 双向通信：构建进度订阅 |
| Server-Sent Events (SSE) | 单向推送 | 告警推送，比WebSocket简单 |

---

## 部署与运维

| 技术 | 用途 | 选择理由 |
|------|------|----------|
| Docker | 容器化 | 标准化构建部署 |
| Helm | K8s包管理 | 简化K8s部署配置 |
| swag | API文档生成 | 从Go注释生成Swagger文档 |

---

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

---
*Generated: 2026-04-21*