# Phase 22: Remaining Page Components - Context

**Gathered:** 2026-05-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 22 delivers: 5 个 K8s 列表页面 (Deployment, Service, ConfigMap, Secret, HPA) 使用标准 Ant Design Table 分页控件，显示"当前显示 N 条，还有 M 条可加载"。

**Scope:**
- 更新 `kubernetes.ts` API client: listDeployments/listServices/listConfigMaps/listSecrets/listHPAs 支持 pagination options (limit + continueToken)
- DeploymentListPage 改造: 使用 useK8sPaginatedList + Ant Design Table pagination
- ServiceListPage 改造: 同上
- ConfigMapListPage 改造: 同上
- SecretListPage 改造: 同上
- HPAListPage 改造: 同上

**This phase does NOT include:**
- 新功能 — 所有模式已在 Phase 21 确定
- Continue token 过期处理 (v2)

</domain>

<decisions>
## Implementation Decisions

### 复用模式
- **D-01:** 直接复用 `PodListPage` + `useK8sPaginatedList` 模式
  - 来源：Phase 21 D-01 ~ D-04 全部决策
  - API client 更新 + 5 个页面改造，无需额外讨论

### API Client 更新
- **D-02:** listDeployments 支持 `{ limit?, continueToken?, fieldSelector?, labelSelector? }`
  - 理由：与 listPods 保持一致，Deployment 支持 fieldSelector/labelSelector

### API Client 更新
- **D-03:** listServices 支持 `{ limit?, continueToken? }`
  - Service 通常无 labelSelector，直接复用 limit/continueToken

### API Client 更新
- **D-04:** listConfigMaps 支持 `{ limit?, continueToken? }`
  - ConfigMap 通常无 labelSelector，直接复用 limit/continueToken

### API Client 更新
- **D-05:** listSecrets 支持 `{ limit?, continueToken? }`
  - Secret 通常无 labelSelector，直接复用 limit/continueToken

### API Client 更新
- **D-06:** listHPAs 支持 `{ limit?, continueToken?, namespace? }`
  - 理由：HPAListPage 当前使用 `lastNamespace`，保持 namespace 过滤能力

### API Client 返回类型
- **D-07:** 所有 list 方法返回类型更新为包含 `continue?` 和 `remainingItemCount?` 的响应结构
  - 理由：与 `PodListResponse` 保持一致，hook 需要读取这些字段

### Namespace 变更重置分页
- **D-08:** 各页面 queryKey 包含 `selectedNamespace`，namespace 变更自动触发分页状态重置
  - 来源：Phase 21 已验证，useK8sPaginatedList 内部通过 queryKey JSON 序列化检测变更

### HPA Namespace 来源
- **D-09:** HPAListPage 保持使用 `useKubernetesStore((s) => s.lastNamespace)` 作为 namespace
  - 理由：HPA 是集群级别资源，HPAListPage 未使用 outlet context

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Prior Phase Context
- `.planning/phases/21-frontend-pagination-hooks-podlistpage/21-CONTEXT.md` — Phase 21 全部决策：useK8sPaginatedList, PodListPage 模式, showTotal 文本
- `.planning/phases/20-controller-updates/20-CONTEXT.md` — Phase 20 决策：Controller 参数解析模式
- `.planning/phases/19-backend-pagination-infrastructure/19-CONTEXT.md` — Phase 19 决策：PaginatedResponse[T], 默认 limit=20

### Requirements
- `.planning/REQUIREMENTS.md` §v1.5 — DEPLOY-03 (partial), DEPLOY-04, SVC-03 (partial), SVC-04, CM-03 (partial), CM-04, SEC-03 (partial), SEC-04, HPA-03 (partial), HPA-04

### Existing Code
- `frontend/src/hooks/useK8sPaginatedList.ts` — 分页 hook，Phase 21 创建
- `frontend/src/pages/Kubernetes/PodListPage.tsx` — 参考实现，Phase 21 完成
- `frontend/src/api/kubernetes.ts` — 需要更新的 API client
- `frontend/src/pages/Kubernetes/DeploymentListPage.tsx` — 待改造
- `frontend/src/pages/Kubernetes/ServiceListPage.tsx` — 待改造
- `frontend/src/pages/Kubernetes/ConfigMapListPage.tsx` — 待改造
- `frontend/src/pages/Kubernetes/SecretListPage.tsx` — 待改造
- `frontend/src/pages/Kubernetes/HPAListPage.tsx` — 待改造

</canonical_refs>

<codebase_context>
## Existing Code Insights

### Reusable Assets
- `useK8sPaginatedList<T>` hook — 所有 5 个页面复用同一个 hook
- `PodListPage.tsx` — 完整参考实现，直接复制改造即可

### Established Patterns
- TanStack Query (`useQuery`) + `useK8sPaginatedList` — 数据获取
- Ant Design Table `pagination={{ total, pageSize, showTotal, onChange }}` — 分页控件
- showTotal: `(total, range) => \`当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载\``

### Integration Points
- API client 更新 → 5 个页面改造 → Table pagination prop
- namespace 变更 → queryKey 变化 → hook 内部 reset items + continueToken

</codebase_context>

<specifics>
## Specific Ideas

- API client 返回类型应改为与 `PodListResponse` 一致的结构：`{ items: T[], continue?: string, remainingItemCount?: number }`
- HPAListPage 无需 outlet context，继续使用 `useKubernetesStore((s) => s.lastNamespace)`
- 5 个页面改造工作量类似，可并行进行

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

Continue token 过期处理 defer 到 v2。

</deferred>

---

*Phase: 22-remaining-page-components*
*Context gathered: 2026-05-08*
