import { useCallback } from 'react';
import { Drawer, Form, Input, Select, Button, Space, message } from 'antd';
import { useOnSelectionChange } from '@xyflow/react';
import { useWorkflowStore } from '../../stores/workflowStore';
import type { ShellScriptNodeData, HttpRequestNodeData } from '../../types/workflow';

const { TextArea } = Input;

interface KeyValuePair {
  key: string;
  value: string;
}

function KeyValueEditor({
  value = {},
  onChange,
}: {
  value?: Record<string, string>;
  onChange: (val: Record<string, string>) => void;
}) {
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

export function ConfigPanel() {
  const { nodes, selectedNodeId, updateNodeData, setSelectedNode } = useWorkflowStore();
  const [form] = Form.useForm();

  useOnSelectionChange({
    onChange: useCallback(
      ({ nodes: selectedNodes }) => {
        if (selectedNodes.length === 1) {
          setSelectedNode(selectedNodes[0].id);
        } else {
          setSelectedNode(null);
        }
      },
      [setSelectedNode]
    ),
  });

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  const handleFieldChange = (field: string, value: unknown) => {
    if (selectedNodeId) {
      updateNodeData(selectedNodeId, { [field]: value });
    }
  };

  const renderShellScriptConfig = () => {
    const data = selectedNode?.data as ShellScriptNodeData;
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
    const data = selectedNode?.data as HttpRequestNodeData;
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
      width={320}
      open={!!selectedNodeId}
      onClose={() => setSelectedNode(null)}
      getContainer={false}
      styles={{ body: { padding: 16 } }}
    >
      {!selectedNodeId ? (
        <div style={{ textAlign: 'center', color: '#999', marginTop: 80 }}>
          请选择节点
        </div>
      ) : selectedNode?.type === 'shellScript' ? (
        renderShellScriptConfig()
      ) : selectedNode?.type === 'httpRequest' ? (
        renderHttpRequestConfig()
      ) : (
        <div style={{ textAlign: 'center', color: '#999', marginTop: 80 }}>
          不支持的节点类型
        </div>
      )}
    </Drawer>
  );
}
