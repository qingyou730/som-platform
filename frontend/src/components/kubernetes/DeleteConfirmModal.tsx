import { useState } from 'react';
import { Alert } from '../ui/shadcn-compat';
import { Modal, Input } from '../ui/shadcn-compat';

interface DeleteConfirmModalProps {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  resourceType: string;
  resourceName: string;
  affectedCount?: number;
  isDeleting?: boolean;
}

export default function DeleteConfirmModal({
  open,
  onCancel,
  onConfirm,
  resourceType,
  resourceName,
  affectedCount,
  isDeleting = false,
}: DeleteConfirmModalProps) {
  const [inputValue, setInputValue] = useState('');
  const nameMatches = inputValue === resourceName;

  const handleConfirm = () => {
    if (nameMatches) {
      onConfirm();
    }
  };

  const handleCancel = () => {
    setInputValue('');
    onCancel();
  };

  return (
    <Modal
      title={`确认删除 ${resourceType}`}
      open={open}
      onCancel={handleCancel}
      footer={[
        <button
          key="cancel"
          onClick={handleCancel}
          className="px-4 py-2 text-sm text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
          disabled={isDeleting}
        >
          取消
        </button>,
        <button
          key="confirm"
          onClick={handleConfirm}
          disabled={!nameMatches || isDeleting}
          className={`px-4 py-2 text-sm text-white rounded ${
            nameMatches && !isDeleting
              ? 'bg-red-500 hover:bg-red-600'
              : 'bg-gray-300 cursor-not-allowed'
          }`}
        >
          {isDeleting ? '删除中...' : '确认删除'}
        </button>,
      ]}
    >
      <div className="space-y-4">
        {affectedCount !== undefined && affectedCount > 0 && (
          <Alert
            type="warning"
            message={`此操作将删除 ${affectedCount} 个相关资源，且不可撤销`}
          />
        )}

        <div>
          <label className="text-sm text-gray-600 mb-2 block">
            请输入 "{resourceName}" 确认删除
          </label>
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="输入资源名称"
            disabled={isDeleting}
          />
        </div>
      </div>
    </Modal>
  );
}
