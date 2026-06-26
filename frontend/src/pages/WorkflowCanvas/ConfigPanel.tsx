import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { Button, Popconfirm, Tag, Divider, Spin, Collapse } from '../../components/ui/shadcn-compat';
import { type Node, type Edge } from '@xyflow/react';
import { FileTextOutlined, CheckCircleOutlined, CloseCircleOutlined, LoadingOutlined, ClockCircleOutlined, PlayCircleOutlined } from '../../components/ui/icons';
import type { WorkflowNodeExecutionStatus } from '../../types/workflow';
import { hostApi, scriptApi, type Host, type Script } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Drawer, Form, Input, Select, Switch, InputNumber } from '../../components/ui/shadcn-compat';

interface ConfigPanelProps {
  nodes: Node[];
  edges: Edge[];
  setNodes: (nodes: Node[] | ((nodes: Node[]) => Node[])) => void;
  setEdges: (edges: Edge[] | ((edges: Edge[]) => Edge[])) => void;
  onEdgesChange: (changes: any[]) => void;
  executionId?: number;
  onViewNodeLogs?: (nodeId: string) => void;
  onExecuteNode?: (nodeId: string) => void;
  selectedNodeId: string | null;
  onNodeSelect: (nodeId: string | null) => void;
}

const statusConfig: Record<WorkflowNodeExecutionStatus, { color: string; icon: React.ReactNode; label: string }> = {
  pending: { color: '#e4e4e7', icon: <ClockCircleOutlined />, label: '等待中' },
  running: { color: '#18181b', icon: <LoadingOutlined />, label: '执行中' },
  success: { color: '#16a34a', icon: <CheckCircleOutlined />, label: '成功' },
  failed: { color: '#ef4444', icon: <CloseCircleOutlined />, label: '失败' },
};

export function ConfigPanel({ nodes, setNodes, setEdges, onViewNodeLogs, onExecuteNode, selectedNodeId, onNodeSelect }: ConfigPanelProps) {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [scripts, setScripts] = useState<Script[]>([]);
  const [loading, setLoading] = useState(false);
  const selectedNodeIdRef = useRef(selectedNodeId);

  // Fetch hosts and scripts when panel opens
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

  // Keep ref in sync after each render
  useEffect(() => {
    selectedNodeIdRef.current = selectedNodeId;
  }, [selectedNodeId]);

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

  const handleFieldChange = useCallback((field: string, value: unknown) => {
    if (selectedNodeIdRef.current) {
      updateNodeData(selectedNodeIdRef.current, { [field]: value });
    }
  }, [updateNodeData]);

  const deleteNode = useCallback(
    (id: string) => {
      setNodes((nds) => nds.filter((n) => n.id !== id));
      setEdges((eds) => eds.filter((edge) => edge.source !== id && edge.target !== id));
      onNodeSelect(null);
    },
    [setNodes, setEdges, onNodeSelect]
  );

  const shellScriptConfig = (
    <Form layout="vertical">
      <Form.Item label="选择主机">
        <Select
          showSearch
          allowClear
          placeholder="选择主机"
          value={selectedNodeData?.hostId}
          onChange={(val) => {
            const host = hosts.find(h => h.id === val);
            handleFieldChange('hostId', val);
            handleFieldChange('hostName', host?.name || '');
          }}
          filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
          options={hosts.map(h => ({ value: h.id, label: h.name }))}
          getPopupContainer={() => document.body}
        />
      </Form.Item>
      <Form.Item label="选择脚本">
        <Select
          showSearch
          allowClear
          placeholder="选择脚本"
          value={selectedNodeData?.scriptId}
          onChange={(val) => {
            const script = scripts.find(s => s.id === val);
            handleFieldChange('scriptId', val);
            handleFieldChange('scriptName', script?.name || '');
          }}
          filterOption={(input, option) => (option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
          options={scripts.map(s => ({ value: s.id, label: s.name }))}
          getPopupContainer={() => document.body}
        />
      </Form.Item>
      <Form.Item label="参数">
        <Input
          value={selectedNodeData?.parameters || ''}
          onChange={(e) => handleFieldChange('parameters', e.target.value)}
          placeholder="输入脚本参数，多个参数用空格分隔"
        />
      </Form.Item>
      <Collapse ghost items={[{
        key: 'advanced',
        label: '高级配置',
        children: (
          <>
            <Form.Item label="超时时间">
              <Input
                value={selectedNodeData?.timeout || ''}
                onChange={(e) => handleFieldChange('timeout', e.target.value)}
                placeholder="例如: 300s"
              />
            </Form.Item>
            <Form.Item label="启用重试" valuePropName="checked">
              <Switch
                checked={!!selectedNodeData?.retryEnabled}
                onChange={(val) => handleFieldChange('retryEnabled', val)}
              />
            </Form.Item>
            {selectedNodeData?.retryEnabled && (
              <>
                <Form.Item label="最大重试次数">
                  <InputNumber
                    min={1}
                    max={10}
                    value={selectedNodeData?.retryMaxAttempts || 3}
                    onChange={(val) => handleFieldChange('retryMaxAttempts', val)}
                    style={{ width: '100%' }}
                  />
                </Form.Item>
                <Form.Item label="退避策略">
                  <Select
                    value={selectedNodeData?.backoffType || 'fixed'}
                    onChange={(val) => handleFieldChange('backoffType', val)}
                    options={[
                      { value: 'fixed', label: '固定间隔' },
                      { value: 'exponential', label: '指数退避' },
                    ]}
                    getPopupContainer={() => document.body}
                  />
                </Form.Item>
                <Form.Item label="重试间隔">
                  <Input
                    value={selectedNodeData?.retryInterval || ''}
                    onChange={(e) => handleFieldChange('retryInterval', e.target.value)}
                    placeholder="例如: 5s"
                  />
                </Form.Item>
              </>
            )}
          </>
        ),
      }]} />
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

  const getNodeTypeLabel = () => {
    if (!selectedNode) return '';
    const type = selectedNode.type;
    if (type === 'shellScript') return 'Shell Script';
    if (type === 'condition') return '条件分支';
    if (type === 'approval') return '人工审批';
    return type || 'Unknown';
  };

  return (
    <Drawer
      title={`配置: ${getNodeTypeLabel()}`}
      placement="right"
      open={!!selectedNodeId}
      onClose={() => onNodeSelect(null)}
      getContainer={false}
      styles={{ wrapper: { width: 320 }, body: { padding: 16 } }}
    >
      {!selectedNodeId ? (
        <div style={{ textAlign: 'center', color: '#9ca3af', marginTop: 80 }}>
          请选择节点
        </div>
      ) : (
        <>
          {executionStatus && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>执行状态</div>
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
            loading ? <Spin style={{ display: 'block', textAlign: 'center', marginTop: 20 }} /> : shellScriptConfig
          ) : selectedNode?.type === 'condition' ? (
            <Form layout="vertical">
              <Form.Item label="条件表达式">
                <Input.TextArea
                  value={selectedNodeData?.expression || ''}
                  onChange={(e) => handleFieldChange('expression', e.target.value)}
                  placeholder="输入条件表达式"
                  rows={4}
                />
              </Form.Item>
            </Form>
          ) : selectedNode?.type === 'approval' ? (
            <div style={{ textAlign: 'center', color: '#6b7280', marginTop: 40, padding: '0 16px' }}>
              <div style={{ fontSize: 14, marginBottom: 12 }}>
                审批节点 - 执行到此将暂停等待审批
              </div>
              <Tag color="purple" style={{ fontSize: 12, padding: '4px 12px' }}>
                <ClockCircleOutlined /> 人工审批
              </Tag>
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: '#9ca3af', marginTop: 80 }}>
              不支持的节点类型
            </div>
          )}

          {onViewNodeLogs && (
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

          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #e4e4e7' }}>
              <Popconfirm
                title="删除节点"
                description="确定要删除此节点吗？"
              onConfirm={() => {
                if (selectedNodeId) {
                  deleteNode(selectedNodeId);
                }
              }}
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
