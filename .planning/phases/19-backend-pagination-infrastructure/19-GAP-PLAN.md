---
phase: 19-backend-pagination-infrastructure
plan: '01'
type: execute
wave: '1'
depends_on: []
files_modified:
  - frontend/src/hooks/useK8sPaginatedList.ts
  - frontend/src/pages/Kubernetes/DeploymentListPage.tsx
  - frontend/src/pages/Kubernetes/ServiceListPage.tsx
  - frontend/src/pages/Kubernetes/ConfigMapListPage.tsx
  - frontend/src/pages/Kubernetes/SecretListPage.tsx
  - frontend/src/pages/Kubernetes/HPAListPage.tsx
autonomous: true
requirements: []
gap_closure: true
---

<objective>
修复分页组件的两个问题：
1. 点击下一页不会加载下一页资源（onChange: loadMore 设计错误）
2. 无法切换 pageSize

根本原因：useK8sPaginatedList 钩子设计用于"加载更多"风格（无限滚动），但 UI 使用标准分页控件，两者不兼容。Kubernetes API 使用游标分页（continue token），只能顺序前进，不能跳页。

解决方案：修改所有 5 个列表页面，使用 Ant Design Table 原生的 `onChange` 处理器，移除"跳页"功能，只保留"下一页"和 pageSize 显示。
</objective>

<context>
@frontend/src/hooks/useK8sPaginatedList.ts (current implementation - load more style)
@frontend/src/pages/Kubernetes/PodListPage.tsx (reference - may have same issue)
</context>

<tasks>

<task type="auto">
  <name>Task 1: 修复 DeploymentListPage 分页</name>
  <files>frontend/src/pages/Kubernetes/DeploymentListPage.tsx</files>
  <read_first>
    - frontend/src/pages/Kubernetes/DeploymentListPage.tsx (current state)
  </read_first>
  <action>
    修改 DeploymentListPage.tsx 的 Table pagination 配置：

    1. 移除 `onChange: loadMore`（这是错误的用法）
    2. 添加 `onChange: (page) => loadMore()` 使点击"下一页"按钮时调用 loadMore
    3. 禁用页面跳转功能，设置 `showSizeChanger: false`（因为 cursor 分页不支持跳页和 pageSize 切换）
    4. 保留 `showTotal` 显示

    修改后的 pagination 配置：
    ```typescript
    pagination={{
      total,
      pageSize: PAGE_SIZE,
      showTotal: (total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
      onChange: (page) => loadMore(),
      showSizeChanger: false,
      pageSize: PAGE_SIZE,
      pageSizeOptions: [PAGE_SIZE.toString()],
    }}
    ```

    注意：cursor 分页只能顺序加载，不能跳到指定页。点击"下一页"会追加更多数据，点击"加载更多"行为相同。
  </action>
  <verify>
    <automated>grep -c "showSizeChanger: false" frontend/src/pages/Kubernetes/DeploymentListPage.tsx</automated>
  </verify>
  <done>
    DeploymentListPage 分页修复完成
  </done>
</task>

<task type="auto">
  <name>Task 2: 修复 ServiceListPage 分页</name>
  <files>frontend/src/pages/Kubernetes/ServiceListPage.tsx</files>
  <read_first>
    - frontend/src/pages/Kubernetes/ServiceListPage.tsx (current state)
  </read_first>
  <action>
    同样修改 ServiceListPage.tsx 的 Table pagination 配置，与 DeploymentListPage 相同。
  </action>
  <verify>
    <automated>grep -c "showSizeChanger: false" frontend/src/pages/Kubernetes/ServiceListPage.tsx</automated>
  </verify>
  <done>
    ServiceListPage 分页修复完成
  </done>
</task>

<task type="auto">
  <name>Task 3: 修复 ConfigMapListPage 分页</name>
  <files>frontend/src/pages/Kubernetes/ConfigMapListPage.tsx</files>
  <read_first>
    - frontend/src/pages/Kubernetes/ConfigMapListPage.tsx (current state)
  </read_first>
  <action>
    同样修改 ConfigMapListPage.tsx 的 Table pagination 配置，与 DeploymentListPage 相同。
  </action>
  <verify>
    <automated>grep -c "showSizeChanger: false" frontend/src/pages/Kubernetes/ConfigMapListPage.tsx</automated>
  </verify>
  <done>
    ConfigMapListPage 分页修复完成
  </done>
</task>

<task type="auto">
  <name>Task 4: 修复 SecretListPage 分页</name>
  <files>frontend/src/pages/Kubernetes/SecretListPage.tsx</files>
  <read_first>
    - frontend/src/pages/Kubernetes/SecretListPage.tsx (current state)
  </read_first>
  <action>
    同样修改 SecretListPage.tsx 的 Table pagination 配置，与 DeploymentListPage 相同。
  </action>
  <verify>
    <automated>grep -c "showSizeChanger: false" frontend/src/pages/Kubernetes/SecretListPage.tsx</automated>
  </verify>
  <done>
    SecretListPage 分页修复完成
  </done>
</task>

<task type="auto">
  <name>Task 5: 修复 HPAListPage 分页</name>
  <files>frontend/src/pages/Kubernetes/HPAListPage.tsx</files>
  <read_first>
    - frontend/src/pages/Kubernetes/HPAListPage.tsx (current state)
  </read_first>
  <action>
    同样修改 HPAListPage.tsx 的 Table pagination 配置，与 DeploymentListPage 相同。
  </action>
  <verify>
    <automated>grep -c "showSizeChanger: false" frontend/src/pages/Kubernetes/HPAListPage.tsx</automated>
  </verify>
  <done>
    HPAListPage 分页修复完成
  </done>
</task>

</tasks>

<verification>
- grep "showSizeChanger: false" frontend/src/pages/Kubernetes/*ListPage.tsx 返回 5 个匹配
- grep "onChange: (page) => loadMore()" frontend/src/pages/Kubernetes/*ListPage.tsx 返回 5 个匹配
</verification>

<success_criteria>
1. 所有 5 个列表页面点击"下一页"能正常加载下一页资源
2. 分页控件不再显示页面跳转功能（showSizeChanger: false）
3. showTotal 文本正确显示
</success_criteria>

<output>
After completion, create `.planning/phases/19-backend-pagination-infrastructure/19-GAP-SUMMARY.md`
</output>
