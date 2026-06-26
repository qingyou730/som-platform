import { useEffect } from 'react';
import type { User, Role } from '../types/index';
import { useAssignRole } from '../hooks/useAssignRole';
import { notify as message } from '../lib/notify';
import { Modal, Form, Select } from './ui/shadcn-compat';

interface RoleAssignmentModalProps {
  user?: User | null;
  roles: Role[];
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function RoleAssignmentModal({ user, roles, open, onClose, onSuccess }: RoleAssignmentModalProps) {
  const [form] = Form.useForm();
  const assignRole = useAssignRole();

  useEffect(() => {
    if (open && user) {
      form.setFieldsValue({ roleId: user.roleId });
    }
  }, [open, user, form]);

  const handleSubmit = async () => {
    if (!user) return;
    try {
      const values = await form.validateFields();
      await assignRole.mutateAsync({ userId: user.id, roleId: values.roleId });
      onSuccess();
    } catch (error) {
      message.error('操作失败，请稍后重试');
    }
  };

  if (!user) return null;

  return (
    <Modal
      open={open}
      title="授权角色"
      onCancel={onClose}
      onOk={handleSubmit}
      okText="确认提交"
      confirmLoading={assignRole.isPending}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="roleId"
          label="角色"
          rules={[{ required: true, message: '请选择角色' }]}
        >
          <Select placeholder="请选择角色" defaultValue={user?.roleId}>
            {roles.map(role => (
              <Select.Option key={role.id} value={role.id}>
                {role.name}
              </Select.Option>
            ))}
          </Select>
        </Form.Item>
      </Form>
    </Modal>
  );
}
