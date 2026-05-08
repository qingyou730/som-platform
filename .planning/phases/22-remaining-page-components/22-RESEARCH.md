# Phase 22: Remaining Page Components - Research

**Researched:** 2026-05-08
**Domain:** React前端 K8s列表分页 + Ant Design Table改造
**Confidence:** HIGH

## Summary

Phase 22将Phase 21建立的`useK8sPaginatedList`模式应用到剩余5个K8s列表页面（Deployment、Service、ConfigMap、Secret、HPA）。所有决策已由用户在Phase 21/22讨论中锁定，无需探索替代方案。

**Primary recommendation:** 直接复制PodListPage模式：API client添加pagination options + 各页面替换useQuery为useK8sPaginatedList + Table pagination.prop配置。

## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** 直接复用PodListPage + useK8sPaginatedList模式
- **D-02:** listDeployments支持 `{ limit?, continueToken?, fieldSelector?, labelSelector? }`
- **D-03:** listServices支持 `{ limit?, continueToken? }`
- **D-04:** listConfigMaps支持 `{ limit?, continueToken? }`
- **D-05:** listSecrets支持 `{ limit?, continueToken? }`
- **D-06:** listHPAs支持 `{ limit?, continueToken?, namespace? }`
- **D-07:** 所有list方法返回类型更新为包含 `continue?` 和 `remainingItemCount?` 的响应结构
- **D-08:** 各页面queryKey包含selectedNamespace，namespace变更自动触发分页状态重置
- **D-09:** HPAListPage保持使用 `useKubernetesStore((s) => s.lastNamespace)`

### Claude's Discretion

无 — 所有决策已锁定。

### Deferred Ideas (OUT OF SCOPE)

- Continue token过期处理（v2）
- 新功能探索

## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| DEPLOY-03 (partial) | DeploymentListPage使用Ant Design Table pagination配置 | PodListPage参考实现已验证 |
| DEPLOY-04 | 前端显示"当前显示N条，还有M条可加载" | showTotal插槽模式Phase 21已建立 |
| SVC-03 (partial) | ServiceListPage使用Ant Design Table pagination配置 | 同上 |
| SVC-04 | 前端显示"当前显示N条，还有M条可加载" | 同上 |
| CM-03 (partial) | ConfigMapListPage使用Ant Design Table pagination配置 | 同上 |
| CM-04 | 前端显示"当前显示N条，还有M条可加载" | 同上 |
| SEC-03 (partial) | SecretListPage使用Ant Design Table pagination配置 | 同上 |
| SEC-04 | 前端显示"当前显示N条，还有M条可加载" | 同上 |
| HPA-03 (partial) | HPAListPage使用Ant Design Table pagination配置 | 同上 |
| HPA-04 | 前端显示"当前显示N条，还有M条可加载" | 同上 |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19.x | UI框架 | 项目锁定 |
| TanStack Query | v5.x | 数据获取+缓存 | Phase 21建立 |
| Ant Design | v5.x | Table组件 | 项目锁定 |

### Pagination
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| useK8sPaginatedList | Phase 21 | 泛型分页hook | 所有K8s列表复用 |

## Architecture Patterns

### Recommended Project Structure
```
frontend/src/
├── api/
│   └── kubernetes.ts          # 更新：添加pagination options
├── hooks/
│   └── useK8sPaginatedList.ts # 已建立：Phase 21
└── pages/Kubernetes/
    ├── PodListPage.tsx        # 参考实现
    ├── DeploymentListPage.tsx # 改造
    ├── ServiceListPage.tsx    # 改造
    ├── ConfigMapListPage.tsx  # 改造
    ├── SecretListPage.tsx     # 改造
    └── HPAListPage.tsx        # 改造
```

### Pattern 1: API Client Pagination Options

**What:** list*方法接受pagination options `{ limit?, continueToken? }`

**When to use:** 所有K8s list API调用

**Example:**
```typescript
// kubernetes.ts - 需更新
interface ListOptions {
  limit?: number;
  continueToken?: string;
  fieldSelector?: string;
  labelSelector?: string;
}

// listDeployments - D-02: 支持全部options
listDeployments: async (clusterId: number, namespace: string, options?: { limit?: number; continueToken?: string; fieldSelector?: string; labelSelector?: string }): Promise<ListResponse<DeploymentResponse>>

// listServices - D-03: 只支持limit/continueToken
listServices: async (clusterId: number, namespace: string, options?: { limit?: number; continueToken?: string }): Promise<ListResponse<ServiceResponse>>

// 返回类型统一 - D-07
interface ListResponse<T> {
  items: T[];
  continue?: string;
  remainingItemCount?: number;
}
```

### Pattern 2: useK8sPaginatedList Hook Usage

**What:** 替换useQuery，使用useK8sPaginatedList管理分页状态

**When to use:** 所有K8s列表页面

**Example:**
```typescript
// PodListPage参考实现 - frontend/src/pages/Kubernetes/PodListPage.tsx
const PAGE_SIZE = 20;

const {
  items,
  isLoading,
  isFetching,
  loadMore,
  hasMore,
  remaining,
  total,
} = useK8sPaginatedList<PodResponse>({
  queryKey: ['pods', selectedClusterId, selectedNamespace, labelSelector],
  queryFn: (continueToken) =>
    k8sApi.listPods(selectedClusterId!, selectedNamespace, {
      limit: PAGE_SIZE,
      continueToken,
      labelSelector: labelSelector || undefined,
    }),
  enabled: !!selectedClusterId,
});
```

### Pattern 3: Ant Design Table Pagination

**What:** Table配置pagination prop显示分页信息

**When to use:** 所有K8s列表页面

**Example:**
```typescript
// Source: frontend/src/pages/Kubernetes/PodListPage.tsx
<Table
  columns={columns}
  dataSource={items}
  rowKey="name"
  loading={isLoading || isFetching}
  pagination={{
    total,
    pageSize: PAGE_SIZE,
    showTotal: (total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
    onChange: loadMore,
  }}
/>
```

### Anti-Patterns to Avoid

- **使用offset分页:** K8s API不支持，`current`字段不使用
- **直接替换useQuery而不累计items:** useK8sPaginatedList内部维护items累加逻辑
- **queryKey遗漏namespace:** namespace变更时无法自动重置分页状态

## Common Pitfalls

### Pitfall 1: Service/ConfigMap/Secret缺少labelSelector
**What goes wrong:** API client更新时错误添加labelSelector选项
**Why it happens:** 与Deployment不同，这些资源通常不需要labelSelector过滤
**How to avoid:** 遵循D-03/D-04/D-05决策，Service/ConfigMap/Secret只支持limit/continueToken

### Pitfall 2: HPA使用outlet context而非store
**What goes wrong:** HPAListPage使用useOutletContext导致namespace为undefined
**Why it happens:** HPAListPage不在namespace outlet内
**How to avoid:** 遵循D-09，继续使用 `useKubernetesStore((s) => s.lastNamespace)`

### Pitfall 3: API返回类型未更新导致类型错误
**What goes wrong:** list*方法仍返回T[]而非ListResponse<T>
**Why it happens:** 前端API client返回类型与后端实际响应结构不匹配
**How to avoid:** 确保所有list*方法返回类型包含items/continue/remainingItemCount

## Code Examples

### API Client更新 - kubernetes.ts

```typescript
// ============ ListResponse统一类型 ============
export interface ListResponse<T> {
  items: T[];
  continue?: string;
  remainingItemCount?: number;
}

// ============ Deployment API - D-02 ============
listDeployments: async (
  clusterId: number,
  namespace: string,
  options?: {
    limit?: number;
    continueToken?: string;
    fieldSelector?: string;
    labelSelector?: string;
  }
): Promise<ListResponse<DeploymentResponse>> => {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continueToken) params.set('continue', options.continueToken);
  if (options?.fieldSelector) params.set('fieldSelector', options.fieldSelector);
  if (options?.labelSelector) params.set('labelSelector', options.labelSelector);
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/deployments`, { params });
  return response.data.data;
},

// ============ Service API - D-03 ============
listServices: async (
  clusterId: number,
  namespace: string,
  options?: { limit?: number; continueToken?: string }
): Promise<ListResponse<ServiceResponse>> => {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continueToken) params.set('continue', options.continueToken);
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/services`, { params });
  return response.data.data;
},

// ============ ConfigMap API - D-04 ============
listConfigMaps: async (
  clusterId: number,
  namespace: string,
  options?: { limit?: number; continueToken?: string }
): Promise<ListResponse<ConfigMapResponse>> => {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continueToken) params.set('continue', options.continueToken);
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/configmaps`, { params });
  return response.data.data;
},

// ============ Secret API - D-05 ============
listSecrets: async (
  clusterId: number,
  namespace: string,
  options?: { limit?: number; continueToken?: string }
): Promise<ListResponse<SecretResponse>> => {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continueToken) params.set('continue', options.continueToken);
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/namespaces/${namespace}/secrets`, { params });
  return response.data.data;
},

// ============ HPA API - D-06 ============
listHPAs: async (
  clusterId: number,
  options?: { limit?: number; continueToken?: string; namespace?: string }
): Promise<ListResponse<HPAResponse>> => {
  const params = new URLSearchParams();
  if (options?.limit) params.set('limit', String(options.limit));
  if (options?.continueToken) params.set('continue', options.continueToken);
  if (options?.namespace) params.set('namespace', options.namespace);
  const response = await apiClient.get(`/k8s/clusters/${clusterId}/hpas`, { params });
  return response.data.data;
},
```

### 页面改造模板（DeploymentListPage为例）

```typescript
import { useState } from 'react';
import { Table, Input, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { Link, useOutletContext } from 'react-router-dom';
import { useKubernetesStore } from '../../stores/kubernetesStore';
import { k8sApi, type DeploymentResponse } from '../../api/kubernetes';
import { useK8sPaginatedList } from '../../hooks/useK8sPaginatedList';

const PAGE_SIZE = 20;

export default function DeploymentListPage() {
  const { selectedNamespace } = useOutletContext<{ selectedNamespace: string }>();
  const selectedClusterId = useKubernetesStore((s) => s.selectedClusterId);
  const [labelSelector, setLabelSelector] = useState('');

  const {
    items,
    isLoading,
    isFetching,
    loadMore,
    hasMore,
    remaining,
    total,
  } = useK8sPaginatedList<DeploymentResponse>({
    queryKey: ['deployments', selectedClusterId, selectedNamespace, labelSelector],
    queryFn: (continueToken) =>
      k8sApi.listDeployments(selectedClusterId!, selectedNamespace, {
        limit: PAGE_SIZE,
        continueToken,
        labelSelector: labelSelector || undefined,
      }),
    enabled: !!selectedClusterId,
  });

  // columns保持不变...
  const columns: TableColumnsType<DeploymentResponse> = [
    // ... existing columns
  ];

  return (
    <div className="p-6">
      <h1 className="text-2xl font-semibold mb-6">Deployments</h1>

      <div className="mb-4 flex gap-4">
        <Input.Search
          placeholder="标签筛选 (e.g., app=nginx)"
          value={labelSelector}
          onChange={(e) => setLabelSelector(e.target.value)}
          onSearch={(val) => setLabelSelector(val)}
          allowClear
          style={{ width: 300 }}
        />
      </div>

      <Table
        columns={columns}
        dataSource={items}
        rowKey="name"
        loading={isLoading || isFetching}
        pagination={{
          total,
          pageSize: PAGE_SIZE,
          showTotal: (total, range) => `当前显示 ${range[0]}-${range[1]} 条，还有 ${remaining} 条可加载`,
          onChange: loadMore,
        }}
      />

      {items.length === 0 && !isLoading && (
        <div className="text-center text-gray-500 mt-8">
          <p className="text-lg font-medium">暂无 Deployments</p>
          <p className="text-sm">当前 Namespace 下暂无 Deployments</p>
        </div>
      )}
    </div>
  );
}
```

## Open Questions

1. **API响应类型是否已更新？**
   - What we know: 后端Phase 19已建立PaginatedResponse[T]类型
   - What's unclear: 前端API client当前仍返回T[]而非ListResponse<T>
   - Recommendation: 前端更新与后端保持一致即可

2. **labelSelector在Service/ConfigMap/Secret是否有用例？**
   - What we know: D-03/D-04/D-05明确这些资源不添加labelSelector
   - What's unclear: 是否有特殊业务场景需要
   - Recommendation: 遵循决策，如有需求再扩展

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — purely frontend code/config changes)

## Sources

### Primary (HIGH confidence)
- `.planning/phases/22-remaining-page-components/22-CONTEXT.md` — 全部实现决策
- `.planning/phases/21-frontend-pagination-hooks-podlistpage/21-CONTEXT.md` — useK8sPaginatedList模式
- `frontend/src/hooks/useK8sPaginatedList.ts` — 分页hook实现
- `frontend/src/pages/Kubernetes/PodListPage.tsx` — 参考实现

### Secondary (HIGH confidence)
- `frontend/src/api/kubernetes.ts` — API client需更新
- `frontend/src/pages/Kubernetes/DeploymentListPage.tsx` — 当前实现
- `frontend/src/pages/Kubernetes/ServiceListPage.tsx` — 当前实现
- `frontend/src/pages/Kubernetes/ConfigMapListPage.tsx` — 当前实现
- `frontend/src/pages/Kubernetes/SecretListPage.tsx` — 当前实现
- `frontend/src/pages/Kubernetes/HPAListPage.tsx` — 当前实现

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — 完全继承Phase 21
- Architecture: HIGH — 模式已验证
- Pitfalls: HIGH — 决策锁定，避免探索

**Research date:** 2026-05-08
**Valid until:** 2026-06-08 (30 days — 稳定模式)
