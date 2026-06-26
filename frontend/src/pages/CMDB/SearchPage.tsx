import React, { useState, useCallback } from 'react';
import { Table, Button, Tag, Typography, Empty, Space } from '../../components/ui/shadcn-compat';
import { SearchOutlined } from '../../components/ui/icons';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { cmdbApi, type CIModel, type CIInstance, type CIAttribute } from '../../api/cmdb';
import { Select, Input } from '../../components/ui/shadcn-compat';
import type { SelectProps } from '../../components/ui/shadcn-compat';

const { Title } = Typography;

const STATUS_COLORS: Record<string, string> = {
  normal: 'green',
  maintenance: 'orange',
  offline: 'default',
  unknown: 'default',
};

const STATUS_LABELS: Record<string, string> = {
  normal: '正常',
  maintenance: '维护中',
  offline: '已下线',
  unknown: '未知',
};

const PAGE_SIZE = 10;

const SearchPage: React.FC = () => {
  const navigate = useNavigate();

  // ---- State ----
  const [selectedModelId, setSelectedModelId] = useState<number | undefined>(undefined);
  const [selectedModelName, setSelectedModelName] = useState<string | undefined>(undefined);
  const [selectedAttrName, setSelectedAttrName] = useState<string | undefined>(undefined);
  const [keyword, setKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<CIInstance[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState(1);

  // ---- Queries ----
  const {
    data: models = [],
    isLoading: modelsLoading,
  } = useQuery({
    queryKey: ['cmdb-models'],
    queryFn: cmdbApi.listModels,
  });

  const {
    data: attributes = [],
    isLoading: attributesLoading,
  } = useQuery({
    queryKey: ['cmdb-attributes', selectedModelId],
    queryFn: () => cmdbApi.listAttributes(selectedModelId!),
    enabled: !!selectedModelId,
  });

  // Filter only searchable attributes
  const searchableAttributes = attributes.filter((attr) => attr.isSearchable);

  // ---- Handlers ----
  const handleModelChange = useCallback(
    (value: number | undefined) => {
      setSelectedModelId(value);
      setSelectedAttrName(undefined);
      setSearchResults([]);
      setHasSearched(false);
      setPage(1);
      // Find the model name for search API
      if (value) {
        const model = models.find((m) => m.id === value);
        setSelectedModelName(model?.name);
      } else {
        setSelectedModelName(undefined);
      }
    },
    [models],
  );

  const handleSearch = useCallback(async () => {
    if (!selectedModelId) return;

    setSearching(true);
    setHasSearched(true);
    setPage(1);

    try {
      const results = await cmdbApi.searchInstances({
        model: selectedModelName,
        attr: selectedAttrName || '',
        q: keyword.trim(),
      });
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, [selectedModelName, selectedAttrName, keyword]);

  const handleReset = useCallback(() => {
    setSelectedModelId(undefined);
    setSelectedModelName(undefined);
    setSelectedAttrName(undefined);
    setKeyword('');
    setSearchResults([]);
    setHasSearched(false);
    setPage(1);
  }, []);

  // ---- Computed ----
  const paginatedResults = searchResults.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  // ---- Table columns ----
  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 80,
    },
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      render: (status: string) => (
        <Tag color={STATUS_COLORS[status] || 'default'}>
          {STATUS_LABELS[status] || status || '未知'}
        </Tag>
      ),
    },
    {
      title: '模型名',
      key: 'modelName',
      width: 150,
      ellipsis: true,
      render: (_: any, record: CIInstance) => {
        const model = models.find((m) => m.id === record.modelId);
        return model?.displayName || model?.name || `模型#${record.modelId}`;
      },
    },
    {
      title: '属性值',
      key: 'attrValue',
      width: 200,
      ellipsis: true,
      render: (_: any, record: CIInstance) => {
        if (!selectedAttrName || !record.attrs) return '-';
        const val = record.attrs[selectedAttrName];
        return val !== undefined && val !== null ? String(val) : '-';
      },
    },
  ];

  // ---- Model options ----
  const modelOptions: SelectProps['options'] = [
    { value: undefined, label: '不限' },
    ...models.map((m: CIModel) => ({
      value: m.id!,
      label: `${m.displayName || m.name}`,
    })),
  ];

  // ---- Attribute options ----
  const attrOptions: SelectProps['options'] = searchableAttributes.map(
    (attr: CIAttribute) => ({
      value: attr.name,
      label: attr.displayName || attr.name,
    }),
  );

  // ---- Render ----
  return (
    <div className="page-shell">
      {/* Title */}
      <Title level={4} className="page-title">
        搜索
      </Title>

      {/* Search Bar */}
      <div
        className="flow-surface flex flex-wrap items-center gap-3 p-4"
      >
        <Select
          placeholder="选择模型"
          loading={modelsLoading}
          value={selectedModelId}
          onChange={handleModelChange}
          style={{ width: 200 }}
          allowClear
          showSearch
          optionFilterProp="label"
          options={modelOptions}
        />
        <Select
          placeholder={selectedModelId ? '选择搜索属性' : '请先选择模型'}
          loading={attributesLoading}
          value={selectedAttrName}
          onChange={setSelectedAttrName}
          style={{ width: 200 }}
          allowClear
          showSearch
          optionFilterProp="label"
          options={attrOptions}
          disabled={!selectedModelId}
          notFoundContent={attributesLoading ? '加载中...' : '无可搜索属性'}
        />
        <Input
          placeholder="输入搜索关键词"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onPressEnter={handleSearch}
          style={{ width: 260 }}
          allowClear
        />
        <Space>
          <Button
            type="primary"
            icon={<SearchOutlined />}
            onClick={handleSearch}
            loading={searching}
            disabled={!selectedModelId}
          >
            搜索
          </Button>
          {hasSearched && (
            <Button onClick={handleReset}>重置</Button>
          )}
        </Space>
      </div>

      {/* Results Table or Empty State */}
      {!hasSearched ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: 200,
          }}
        >
          <Empty description="请输入搜索条件" />
        </div>
      ) : (
        <Table
          dataSource={paginatedResults}
          columns={columns}
          rowKey="id"
          loading={searching}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: searchResults.length,
            showSizeChanger: false,
            showTotal: (total) => `共 ${total} 条`,
            onChange: (p) => setPage(p),
          }}
          onRow={(record) => ({
            onClick: () => navigate(`/cmdb/instances/${record.id}`),
            style: { cursor: 'pointer' },
          })}
          locale={{
            emptyText: '未找到匹配的实例',
          }}
        />
      )}
    </div>
  );
};

export default SearchPage;
