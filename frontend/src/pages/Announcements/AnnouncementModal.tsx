import { useEffect } from 'react';
import dayjs from 'dayjs';
import type { Announcement, CreateAnnouncementRequest } from '../../api/announcement';
import { useCreateAnnouncement, useUpdateAnnouncement } from '../../hooks/useAnnouncementsAdmin';
import { notify as message } from '../../lib/notify';
import { Modal, Form, Input, Select, Switch, DatePicker } from '../../components/ui/shadcn-compat';

const { TextArea } = Input;

interface AnnouncementModalProps {
  open: boolean;
  onClose: () => void;
  editingAnnouncement?: Announcement;
  onSuccess: () => void;
}

export function AnnouncementModal({ open, onClose, editingAnnouncement, onSuccess }: AnnouncementModalProps) {
  const [form] = Form.useForm();
  const createMutation = useCreateAnnouncement();
  const updateMutation = useUpdateAnnouncement();

  const isLoading = createMutation.isPending || updateMutation.isPending;

  useEffect(() => {
    if (open) {
      if (editingAnnouncement) {
        form.setFieldsValue({
          title: editingAnnouncement.title,
          content: editingAnnouncement.content,
          priority: editingAnnouncement.priority,
          isPinned: editingAnnouncement.isPinned,
          startTime: editingAnnouncement.startTime ? dayjs(editingAnnouncement.startTime) : null,
          expiredAt: editingAnnouncement.expiredAt ? dayjs(editingAnnouncement.expiredAt) : null,
        });
      } else {
        form.resetFields();
        form.setFieldsValue({
          priority: 'normal',
          isPinned: false,
        });
      }
    }
  }, [open, editingAnnouncement, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const data: CreateAnnouncementRequest = {
        title: values.title,
        content: values.content,
        priority: values.priority,
        isPinned: values.isPinned || false,
      };
      if (values.startTime) {
        data.startTime = values.startTime.toISOString();
      }
      if (values.expiredAt) {
        data.expiredAt = values.expiredAt.toISOString();
      }

      if (editingAnnouncement) {
        await updateMutation.mutateAsync({ id: editingAnnouncement.id, data });
      } else {
        await createMutation.mutateAsync(data);
      }
      onSuccess();
    } catch (error) {
      message.error('提交失败，请重试');
    }
  };

  return (
    <Modal
      open={open}
      title={editingAnnouncement ? '编辑公告' : '创建公告'}
      onCancel={onClose}
      onOk={handleSubmit}
      okText="确定"
      cancelText="取消"
      width={520}
      confirmLoading={isLoading}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="title"
          label="标题"
          rules={[{ required: true, message: '请输入公告标题' }, { max: 255, message: '标题不能超过255个字符' }]}
        >
          <Input placeholder="请输入公告标题" />
        </Form.Item>

        <Form.Item
          name="content"
          label="内容"
          rules={[{ required: true, message: '请输入公告内容' }]}
        >
          <TextArea rows={4} placeholder="请输入公告内容" />
        </Form.Item>

        <Form.Item
          name="priority"
          label="优先级"
          rules={[{ required: true, message: '请选择优先级' }]}
        >
          <Select>
            <Select.Option value="normal">普通</Select.Option>
            <Select.Option value="high">重要</Select.Option>
            <Select.Option value="urgent">紧急</Select.Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="isPinned"
          label="置顶"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>

        <Form.Item
          name="startTime"
          label="发布时间"
        >
          <DatePicker showTime style={{ width: '100%' }} />
        </Form.Item>

        <Form.Item
          name="expiredAt"
          label="过期时间"
        >
          <DatePicker showTime style={{ width: '100%' }} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
