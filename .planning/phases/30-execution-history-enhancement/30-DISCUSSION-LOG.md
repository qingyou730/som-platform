# Phase 30: 执行历史增强 - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-12
**Phase:** 30-execution-history-enhancement
**Areas discussed:** 过滤策略与 API 设计, N+1 修复方案, 索引设计与迁移, 前端过滤 UI 设计

---

## 1. 过滤策略与 API 设计

| Option | Description | Selected |
|--------|-------------|----------|
| 扩展现有 GET /executions | 在现有列表端点上添加查询参数，改动最小 | |
| 新建 POST /executions/search | POST 请求体携带过滤条件，支持复杂逻辑 | |
| 保留 GET 并添加可选参数 | 时间用 startTime/endTime，状态用逗号分隔字符串 | ✓ |

**User's choice:** 保留 GET 并添加可选参数
**Notes:** 用户选择了 rangeStart/rangeEnd（区间化时间）+ statuses（逗号分隔多选）+ scriptIds + hostIds

### 1b. 过滤参数格式

| Option | Description | Selected |
|--------|-------------|----------|
| 时间: startTime/endTime，状态: status（单选） | 简单直观 | |
| 时间: startTime/endTime，状态: statuses（多选） | 允许多状态过滤 | |
| 时间范围区间化，状态和脚本/主机用 IDs | 最灵活 | ✓ |

**User's choice:** 时间范围区间化，状态和脚本/主机用 IDs

### 1c. 时间范围选择方式

| Option | Description | Selected |
|--------|-------------|----------|
| 预设快捷选项 + 自定义范围 | 今天/最近7天/最近30天等快捷选项 + 自定义 | ✓ |
| 纯自定义日期范围选择器 | 只有开始和结束日期时间 | |
| 相对时间（动态） | 最近N小时/最近N天等动态表达式 | |

**User's choice:** 预设快捷选项 + 自定义范围

---

## 2. N+1 修复方案

| Option | Description | Selected |
|--------|-------------|----------|
| 批量预加载主机信息 | 收集所有 host IDs，一次 IN 查询，内存映射 | |
| GORM Preload 预加载 Hosts | 利用 Preload 预先加载关联 | |
| 新增批量方法 BatchWithHostNames | 显式分离批量逻辑 | |
| 交给研究者决定 | 让研究者评估代码后选择最佳方案 | ✓ |

**User's choice:** 交给研究者决定
**Notes:** 用户想先了解 N+1 问题是什么，确认问题仍存在于代码中后，选择让研究者决定

---

## 3. 索引设计与迁移

### 3a. 索引策略

| Option | Description | Selected |
|--------|-------------|----------|
| 单字段索引（created_at, status, script_id） | 三个独立索引，ORM 自动选择 | |
| 复合索引（created_at, status, script_id） | 一个复合索引覆盖最常用组合 | |
| 复合索引 + 单字段索引混合 | created_at + status 复合，script_id 单字段 | ✓ |

**User's choice:** 复合索引 + 单字段索引混合

### 3b. 迁移方式

| Option | Description | Selected |
|--------|-------------|----------|
| GORM AutoMigrate 自动处理 | 在 AutoMigrate 中声明，GORM 自动创建 | |
| 自定义迁移（现有模式） | 在 runCustomMigrations 中用 ALTER TABLE | |
| 新建迁移文件（推荐） | 独立 SQL 迁移文件，版本化管理 | ✓ |

**User's choice:** 新建迁移文件
**Notes:** 延续 Phase 29 的迁移编号规则，命名 `007_executions_indexes.up.sql`

---

## 4. 前端过滤 UI 设计

### 4a. 过滤器布局

| Option | Description | Selected |
|--------|-------------|----------|
| 表格上方水平折叠面板 | 点击「筛选」按钮展开/收起 | |
| 表格上方始终显示（始终展开） | 无需额外点击，始终可见 | ✓ |
| 侧边抽屉筛选面板 | 过滤器放右侧抽屉 | |

**User's choice:** 表格上方始终显示（始终展开）

### 4b. 过滤组件选择

| Option | Description | Selected |
|--------|-------------|----------|
| Ant Design 组件库 | DatePicker.RangePicker、Select、Input | ✓ |
| 自定义 TailwindCSS 组件 | 纯 TailwindCSS 实现 | |
| 混合方案 | 日期用 Ant Design，状态用 CheckboxGroup | |

**User's choice:** Ant Design 组件库

### 4c. 脚本/主机名称过滤

| Option | Description | Selected |
|--------|-------------|----------|
| 自动补全输入（Select + search） | 实时过滤可选择的脚本/主机 | ✓ |
| 简单输入框模糊匹配 | 普通 Input + 后端 LIKE 查询 | |
| 预加载下拉选择 | 页面加载时获取全部列表 | |

**User's choice:** 自动补全输入（Select + search）

---

## Claude's Discretion

以下领域研究者可自行决定：
- GORM 动态查询构建方式
- N+1 批量查询的具体 SQL 策略
- 前端 autocomplete 的 API 设计（是否复用现有列表 API）
- 预设快捷时间的具体文案和顺序

## Deferred Ideas

- `execution-history-no-records-displayed` — 记录显示问题（tech debt，不在 Phase 30 scope）
- `260508-lt4-execution-history-host-column` — 主机列缺失（tech debt，不在 Phase 30 scope）
