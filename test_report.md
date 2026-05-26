# 工作流列表页功能验证 — QA 测试报告

**测试时间**: 2026-05-19 10:40–10:55
**测试环境**: macOS 26.3.1, Chrome (Vite dev)
**测试范围**: 列表页 + 编辑器

---

## 一、列表页测试

| # | 测试项 | 结果 | 备注 |
|---|--------|------|------|
| 1 | 页面加载 — 表格渲染 | ✅ PASS | Ant Design 表格，6 列正确 |
| 2 | 列表数据正确 | ✅ PASS | API 返回数据与页面显示一致 |
| 3 | 创建新工作流 — 弹窗 | ✅ PASS | 弹窗显示正确，含名称* + 描述 |
| 4 | 创建新工作流 — 必填校验 | ✅ PASS | 空名称提交显示"请输入工作流名称" |
| 5 | 创建新工作流 — 创建成功 | ✅ PASS | 创建后自动跳转编辑器 |
| 6 | 列表展示新创建的工作流 | ✅ PASS | 返回列表后新记录可见 |
| 7 | 编辑按钮 — 跳转编辑器 | ✅ PASS | 点击编辑跳转正确的工作流编辑器 |
| 8 | 返回按钮 — 回到列表 | ✅ PASS | 从编辑器返回列表，数据刷新 |
| 9 | 分页翻页 | ⚠️ SKIP | 仅 1 页数据，无法测试翻页 |
| 10 | 控制台 0 错误 | ✅ PASS | 无 JS Error（仅有 antd/React Flow 警告） |

## 二、编辑器测试

| # | 测试项 | 结果 | 备注 |
|---|--------|------|------|
| 1 | 画布加载 (React Flow) | ✅ PASS | 画布区域渲染 |
| 2 | 节点库显示 | ✅ PASS | Shell Script + HTTP Request |
| 3 | 保存按钮 | ❌ FAIL | 详见 Bug 1 |
| 4 | 执行按钮 | ✅ PASS | 跳转到执行详情页 |
| 5 | 返回按钮 | ✅ PASS | 回到列表页 |

---

## 三、发现的 Bug

### Bug 1 — 保存按钮：API 返回 409 Conflict，前端无错误提示

- **严重度**: P2
- **页面**: 编辑器
- **复现步骤**:
  1. 点击"创建工作流"，填写名称后创建
  2. 自动跳转到编辑器页面
  3. 点击"保存"按钮
- **实际结果**: 
  - 前端无任何成功/错误提示
  - API `PUT /api/v1/workflows/{id}` 返回 HTTP 409 Conflict（空 body）
  - 保存的数据未被持久化
- **期望结果**: 保存成功（200 OK）或前端明确提示错误信息
- **证据**: API 测试返回 `HTTP 409, Body: ''`

### Bug 2 — React Flow 容器缺少显式宽高（Console 警告）

- **严重度**: P3
- **页面**: 编辑器
- **复现步骤**: 进入编辑器页面
- **实际结果**: 浏览器控制台输出 3 条 React Flow 警告
  ```
  [React Flow]: The React Flow parent container needs a width and a height to render the graph.
  ```
- **期望结果**: React Flow 容器应设置明确宽高，避免警告
- **证据**: 浏览器 console 输出

### Bug 3 — antd Drawer 使用已弃用的 `width` 属性

- **严重度**: P3
- **页面**: 编辑器
- **实际结果**: 控制台输出
  ```
  Warning: [antd: Drawer] `width` is deprecated. Please use `size` instead.
  ```
- **期望结果**: 使用 `size` 替代 `width`
- **证据**: 浏览器 console 输出

### Bug 4 — Canvas 接口返回空 body

- **严重度**: P3
- **页面**: API
- **条件**: 空画布时调用 GET /api/v1/workflows/{id}/canvas
- **实际结果**: HTTP 200，body 为空字符串
- **期望结果**: 返回 `{"nodes":[],"edges":[]}` 或合理的空数据格式

### Bug 5 — 不存在的工作流返回 HTTP 404 空 body

- **严重度**: P3
- **页面**: API — GET /api/v1/workflows/999
- **实际结果**: HTTP 404，body 为空字符串
- **期望结果**: 返回 `{"code":1,"message":"workflow not found"}`，与其他 API 一致的错误格式

### Bug 6（潜在问题）— 工作流数据可能被意外修改

- **严重度**: P2（待确认）
- **页面**: 编辑器
- **现象**: 测试过程中，"测试工作流"（ID=1）的描述从空变为"更新后的描述"，updatedAt 从 2026/5/14 更新为 2026-05-19T10:49:47
- **怀疑原因**: 编辑器的"保存"操作可能错误地更新了列表的第一个工作流而非当前工作流
- **需要进一步确认**

---

## 四、API 测试结果

| 端点 | 方法 | 状态码 | 备注 |
|------|------|--------|------|
| /api/v1/auth/login | POST | 200 | 登录正常，返回 token |
| /api/v1/workflows | GET | 200 | 列表正常，含 total + list |
| /api/v1/workflows/{id} | GET | 200 | 单条查询正常 |
| /api/v1/workflows/{id} | PUT | 409 | ❌ Conflict，无法更新 |
| /api/v1/workflows/{id}/canvas | GET | 200(空) | ⚠️ 空 body |
| /api/v1/workflows/{id}/execute | POST | - | 跳转执行页 |
| /api/v1/workflows/999 | GET | 404(空) | ⚠️ 无错误信息 |

---

## 五、综合评估

**整体质量评分**: B-

**优点**:
- 列表页基础 CRUD 流程完整
- 创建工作流弹窗校验正常
- 列表/编辑器/执行详情页之间的路由跳转正确
- 控制台无 JS Error

**主要问题**:
- ⚠️ 保存功能失效（API 409 Conflict）— 这是最影响功能完整性的问题
- ⚠️ 疑似保存操作可能错写其他工作流数据（Bug 6 需确认）
- antd/React Flow 有控制台警告需清理

**生产就绪性**: ❌ NEEDS WORK
- 保存功能必须修复后才能投入生产
- 预计修复周期：1–2 天（含调试和回归测试）
