import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Drawer, Form, Input, Button, Popconfirm, Tag, Divider, message, Spin, Select } from 'antd';
import { useOnSelectionChange, type Node, type Edge } from '@xyflow/react';
import { FileTextOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined, PlayCircleOutlined } from '@ant-design/icons';
import type { ShellScriptNodeData, WorkflowNodeExecutionStatus } from '../../types/workflow';
import { hostApi, scriptApi, type Host, type Script } from '../../api/operations';

interface ConfigPanelProps {
  nodes: Node[];
  edges: Edge[];
  setNodes: (nodes: Node[] | ((nodes: Node[]) => Node[])) => void;
  onEdgesChange: (changes: any[]) => void;
  executionId?: number;
  onViewNodeLogs?: (nodeId: string) => void;
  onExecuteNode?: (nodeId: string) => void;
}

const statusConfig: Record<WorkflowNodeExecutionStatus, { color: string; icon: React.ReactNode; label: string }> = {
  pending: { color: '#d9d9d9', icon: <ClockCircleOutlined />, label: '等待中' },
  running: { color: '#1677ff', icon: <LoadingOutlined />, label: '执行中' },
  success: { color: '#52c41a', icon: <CheckCircleOutlined />, label: '成功' },
  failed: { color: '#ff4d4f', icon: <CloseCircleOutlined />, label: '失败' },
};

export function ConfigPanel({ nodes, setNodes, executionId, onViewNodeLogs, onExecuteNode }: ConfigPanelProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedNodeId) {
      const fetchData = async () => {
        setLoading(true);
        try {
          const [hostsRes, scriptsRes] = await Promise.all([
            hostApi.list(1, 100),
            scriptApi.list(1, 100),
          ]);
          setHosts(hostsRes.items);
          setScripts(scriptsRes.items);
        } catch (err) {
          message.error('Failed to load hosts and scripts');
        } finally {
          setLoading(false);
        }
      };
      fetchData();
    }
  }, [selectedNodeId]);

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
  const selectedNodeData = selectedNode?.data as any;
  const executionStatus = selectedNodeData?.executionStatus as WorkflowNodeExecutionStatus | undefined;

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
    console.log('handleFieldChange:', field, value);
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
    if (loading) {
      return <Spin style={{ display: 'block', textAlign: 'center', marginTop: 20 }} />;
    }
    return (
      <Form layout="vertical" ref={containerRef} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
        <Form.Item label="选择主机">
          <Select
            showSearch
            allowClear
            placeholder="选择主机"
            value={data?.hostId}
            onChange={(val) => {
              console.log('host onChange:', val);
              const host = hosts.find(h => h.id === val);
              if (selectedNodeId) {
                updateNodeData(selectedNodeId, { hostId: val, hostName: host?.name || '' });
              }
            }}
            filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
            options={hosts.map(h => ({ value: h.id, label: h.name }))}
            getPopupContainer={(trigger) => trigger.parentElement || document.body}
          />
        </Form.Item>
        <Form.Item label="选择脚本">
          <Select
            showSearch
            allowClear
            placeholder="选择脚本"
            value={data?.scriptId}
            onChange={(val) => {
              console.log('script onChange:', val);
              const script = scripts.find(s => s.id === val);
              if (selectedNodeId) {
                updateNodeData(selectedNodeId, { scriptId: val, scriptName: script?.name || '' });
              }
            }}
            filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
            options={scripts.map(s => ({ value: s.id, label: s.name }))}
            getPopupContainer={(trigger) => trigger.parentElement || document.body}
          />
        </Form.Item>
        <Form.Item label="参数">
          <Input
            value={data?.parameters || ''}
            onChange={(e) => handleFieldChange('parameters', e.target.value)}
            placeholder="输入脚本参数，多个参数用空格分隔"
          />
        </Form.Item>
        <Form.Item label="操作">
          <Button
            icon={<PlayCircleOutlined />}
            onClick={() => selectedNodeId && onExecuteNode?.(selectedNodeId)}
            style={{ marginTop: 8 }}
          >
            运行此节点
          </Button>
        </Form.Item>
      </Form>
    );
  };

  const getNodeTypeLabel = () => {
    if (!selectedNode) return '';
    const type = selectedNode.type;
    if (type === 'shellScript') return 'Shell Script';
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
          {executionStatus && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>执行状态</div>
              <Tag
                icon={statusConfig[executionStatus].icon}
                color={statusConfig[executionStatus].color}
                style={{ fontSize: 12, padding: '4px 8px' }}
              >
                {statusConfig[executionStatus].label}
              </Tag>
            </div>
          )}

          {selectedNode?.type === 'shellScript' ? (
            renderShellScriptConfig()
          ) : (
            <div style={{ textAlign: 'center', color: '#999', marginTop: 80 }}>
              不支持的节点类型
            </div>
          )}

          {executionId && onViewNodeLogs && (
            <>
              <Divider />
              <Button
                icon={<FileTextOutlined />}
                onClick={() => selectedNodeId && onViewNodeLogs(selectedNodeId)}
                block
              >
                查看日志
              </Button>
            </>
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
