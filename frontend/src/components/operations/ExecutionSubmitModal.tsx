import { useSubmitExecution } from '../../hooks/useExecutions';
import { useScripts } from '../../hooks/useScripts';
import { useHosts } from '../../hooks/useHosts';
import type { SubmitExecutionRequest } from '../../api/operations';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Select, Radio } from '../ui/shadcn-compat';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess?: (executionId: string) => void;
}

export function ExecutionSubmitModal({ open, onClose, onSuccess }: Props) {
  const [form] = Form.useForm();
  const submitMutation = useSubmitExecution();
  const { scripts } = useScripts(1, 100);
  const { hosts } = useHosts(1, 100);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: SubmitExecutionRequest = {
        scriptId: values.scriptId,
        hostIds: values.hostIds,
        mode: values.mode || 'serial',
      };

      const result = await submitMutation.mutateAsync(data);
      message.success('执行已提交');
      form.resetFields();
      onClose();
      onSuccess?.(result.executionId);
    } catch (err) {
      // Form validation error or API error
    }
  };

  const scriptOptions = scripts.map((s) => ({
    value: s.id,
    label: `${s.name} (${s.interpreter})`,
  }));

  const hostOptions = hosts.map((h) => ({
    value: h.id,
    label: `${h.name} (${h.hostname})`,
  }));

  return (
    <Modal
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      title="提交执行"
      okText="提交"
      cancelText="取消"
      confirmLoading={submitMutation.isPending}
      width={520}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ mode: 'serial' }}
      >
        <Form.Item
          name="scriptId"
          label="选择脚本"
          rules={[{ required: true, message: '请选择要执行的脚本' }]}
        >
          <Select
            placeholder="选择脚本"
            showSearch
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
            options={scriptOptions}
          />
        </Form.Item>

        <Form.Item
          name="hostIds"
          label="目标主机"
          rules={[{ required: true, message: '请选择目标主机', type: 'array', min: 1 }]}
        >
          <Select
            placeholder="选择目标主机"
            mode="multiple"
            showSearch
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
            options={hostOptions}
          />
        </Form.Item>

        <Form.Item
          name="mode"
          label="执行模式"
          rules={[{ required: true }]}
        >
          <Radio.Group>
            <Radio value="serial">
              <span className="font-medium">串行执行</span>
              <span className="text-gray-500 text-sm ml-2">逐台主机顺序执行</span>
            </Radio>
            <br />
            <Radio value="parallel">
              <span className="font-medium">并行执行</span>
              <span className="text-gray-500 text-sm ml-2">多台主机同时执行</span>
            </Radio>
          </Radio.Group>
        </Form.Item>
      </Form>
    </Modal>
  );
}
