import { useState, useCallback, useMemo } from 'react';
import { Drawer, Form, Input, Select, Button, Space, Popconfirm } from 'antd';
import { useOnSelectionChange, type Node, type Edge } from '@xyflow/react';
import type { ShellScriptNodeData, HttpRequestNodeData } from '../../types/workflow';

const { TextArea } = Input;

interface KeyValuePair {
  key: string;
  value: string;
}

interface KeyValueEditorProps {
  value?: Record<string, string>;
  onChange: (val: Record<string, string>) => void;
}

function KeyValueEditor({ value = {}, onChange }: KeyValueEditorProps) {
  const pairs: KeyValuePair[] = Object.entries(value || {}).map(([key, val]) => ({ key, value: val }));

  const updatePair = (index: number, field: 'key' | 'value', newVal: string) => {
    const newPairs = [...pairs];
    newPairs[index] = { ...newPairs[index], [field]: newVal };
    const newObj: Record<string, string> = {};
    newPairs.forEach((p) => {
      if (p.key) newObj[p.key] = p.value;
    });
    onChange(newObj);
  };

  const addPair = () => {
    onChange({ ...value, '': '' });
  };

  const removePair = (key: string) => {
    const newObj = { ...value };
    delete newObj[key];
    onChange(newObj);
  };

  return (
    <div>
      {pairs.map((pair, index) => (
        <Space key={index} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
          <Input
            placeholder="key"
            value={pair.key}
            onChange={(e) => updatePair(index, 'key', e.target.value)}
            style={{ width: 120 }}
          />
          <Input
            placeholder="value"
            value={pair.value}
            onChange={(e) => updatePair(index, 'value', e.target.value)}
            style={{ width: 120 }}
          />
          <Button type="text" danger size="small" onClick={() => removePair(pair.key)}>
            删除
          </Button>
        </Space>
      ))}
      <Button type="dashed" size="small" onClick={addPair}>
        + 添加参数
      </Button>
    </div>
  );
}

interface ConfigPanelProps {
  nodes: Node[];
  edges: Edge[];
  setNodes: (nodes: Node[] | ((nodes: Node[]) => Node[])) => void;
  onEdgesChange: (changes: any[]) => void;
}

export function ConfigPanel({ nodes, setNodes }: ConfigPanelProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useOnSelectionChange({
    onChange: useCallback(
      ({ nodes: selectedNodes }: { nodes: Node[] }) => {
        if (selectedNodes.length === 1) {
          setSelectedNodeId(selectedNodes[0].id);
        } else {
          setSelectedNodeId(null);
        }
      },
      []
    ),
  });

  const selectedNode = useMemo(() => nodes.find((n) => n.id === selectedNodeId), [nodes, selectedNodeId]);

  const updateNodeData = useCallback(
    (id: string, newData: Record<string, unknown>) => {
      setNodes((nds) =>
        nds.map((n) =>
          n.id === id ? { ...n, data: { ...n.data, ...newData } } : n
        )
      );
    },
    [setNodes]
  );

  const handleFieldChange = (field: string, value: unknown) => {
    if (selectedNodeId) {
      updateNodeData(selectedNodeId, { [field]: value });
    }
  };

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== id));
      setSelectedNodeId(null);
    },
    [setNodes]
  );

  const renderShellScriptConfig = () => {
    const data = selectedNode?.data as unknown as ShellScriptNodeData;
    return (
      <Form layout="vertical">
        <Form.Item label="脚本路径">
          <Input
            value={data?.scriptPath || ''}
            onChange={(e) => handleFieldChange('scriptPath', e.target.value)}
            placeholder="例如: /scripts/deploy.sh"
          />
        </Form.Item>
        <Form.Item label="参数">
          <KeyValueEditor
            value={data?.parameters || {}}
            onChange={(val) => handleFieldChange('parameters', val)}
          />
        </Form.Item>
      </Form>
    );
  };

  const renderHttpRequestConfig = () => {
    const data = selectedNode?.data as unknown as HttpRequestNodeData;
    return (
      <Form layout="vertical">
        <Form.Item label="URL">
          <Input
            value={data?.url || ''}
            onChange={(e) => handleFieldChange('url', e.target.value)}
            placeholder="例如: https://api.example.com/endpoint"
          />
        </Form.Item>
        <Form.Item label="Method">
          <Select
            value={data?.method || 'GET'}
            onChange={(val) => handleFieldChange('method', val)}
          >
            <Select.Option value="GET">GET</Select.Option>
            <Select.Option value="POST">POST</Select.Option>
            <Select.Option value="PUT">PUT</Select.Option>
            <Select.Option value="DELETE">DELETE</Select.Option>
            <Select.Option value="PATCH">PATCH</Select.Option>
          </Select>
        </Form.Item>
        <Form.Item label="Headers">
          <KeyValueEditor
            value={data?.headers || {}}
            onChange={(val) => handleFieldChange('headers', val)}
          />
        </Form.Item>
        <Form.Item label="Body">
          <TextArea
            value={data?.body || ''}
            onChange={(e) => handleFieldChange('body', e.target.value)}
            rows={4}
            placeholder="请求体内容 (JSON 或纯文本)"
          />
        </Form.Item>
      </Form>
    );
  };

  const getNodeTypeLabel = () => {
    if (!selectedNode) return '';
    const type = selectedNode.type;
    if (type === 'shellScript') return 'Shell Script';
    if (type === 'httpRequest') return 'HTTP Request';
    return type || 'Unknown';
  };

  return (
    <Drawer
      title={`配置: ${getNodeTypeLabel()}`}
      placement="right"
      open={!!selectedNodeId}
      onClose={() => setSelectedNodeId(null)}
      getContainer={false}
      styles={{ wrapper: { width: 320 }, body: { padding: 16 } }}
    >
      {!selectedNodeId ? (
        <div style={{ textAlign: 'center', color: '#999', marginTop: 80 }}>
          请选择节点
        </div>
      ) : (
        <>
          {selectedNode?.type === 'shellScript' ? (
            renderShellScriptConfig()
          ) : selectedNode?.type === 'httpRequest' ? (
            renderHttpRequestConfig()
          ) : (
            <div style={{ textAlign: 'center', color: '#999', marginTop: 80 }}>
              不支持的节点类型
            </div>
          )}
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f0f0f0' }}>
            <Popconfirm
              title="删除节点"
              description="确定要删除此节点吗？"
              onConfirm={() => selectedNodeId && deleteNode(selectedNodeId)}
              okText="确定"
              cancelText="取消"
              okButtonProps={{ danger: true }}
            >
              <Button danger block>
                删除节点
              </Button>
            </Popconfirm>
          </div>
        </>
      )}
    </Drawer>
  );
}
