import React from 'react';
import type { CIAttribute } from '../../api/cmdb';
import dayjs from 'dayjs';
import { Input, InputNumber, Switch, DatePicker, Select } from '../ui/shadcn-compat';

const { TextArea } = Input;

export interface DynamicFieldRendererProps {
  /** 属性定义 */
  attribute: CIAttribute;
  /** 当前值 */
  value?: any;
  /** 值变更回调 */
  onChange?: (value: any) => void;
  /** 是否禁用 */
  disabled?: boolean;
  /** 占位符 */
  placeholder?: string;
}

/**
 * DynamicFieldRenderer — 根据 CIAttribute.fieldType 动态渲染对应的 Ant Design 表单字段。
 *
 * 映射规则：
 *   string   → Input
 *   int      → InputNumber
 *   float    → InputNumber (step=0.01)
 *   bool     → Switch
 *   date     → DatePicker
 *   enum     → Select（选项取自 attribute.enumValues.options）
 *   textarea → TextArea
 *   json     → TextArea
 */
const DynamicFieldRenderer: React.FC<DynamicFieldRendererProps> = ({
  attribute,
  value,
  onChange,
  disabled = false,
  placeholder,
}) => {
  const { fieldType, displayName, enumValues } = attribute;

  // ---- string ----
  if (fieldType === 'string') {
    return (
      <Input
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        placeholder={placeholder ?? `请输入${displayName}`}
      />
    );
  }

  // ---- int ----
  if (fieldType === 'int') {
    return (
      <InputNumber
        value={value ?? undefined}
        onChange={(val) => onChange?.(val)}
        disabled={disabled}
        placeholder={placeholder ?? `请输入${displayName}`}
        style={{ width: '100%' }}
        precision={0}
      />
    );
  }

  // ---- float ----
  if (fieldType === 'float') {
    return (
      <InputNumber
        value={value ?? undefined}
        onChange={(val) => onChange?.(val)}
        disabled={disabled}
        placeholder={placeholder ?? `请输入${displayName}`}
        style={{ width: '100%' }}
        step={0.01}
      />
    );
  }

  // ---- bool ----
  if (fieldType === 'bool') {
    const checked = typeof value === 'boolean' ? value : value === 'true' || value === true;
    return (
      <Switch
        checked={checked}
        onChange={(checked) => onChange?.(checked)}
        disabled={disabled}
      />
    );
  }

  // ---- date ----
  if (fieldType === 'date') {
    return (
      <DatePicker
        value={value ? dayjs(value) : null}
        onChange={(date) => onChange?.(date ? date.toISOString() : null)}
        disabled={disabled}
        placeholder={placeholder ?? `请选择${displayName}`}
        style={{ width: '100%' }}
      />
    );
  }

  // ---- enum ----
  if (fieldType === 'enum') {
    const options = enumValues?.options ?? [];
    return (
      <Select
        value={value ?? undefined}
        onChange={(val) => onChange?.(val)}
        disabled={disabled}
        placeholder={placeholder ?? `请选择${displayName}`}
        style={{ width: '100%' }}
        allowClear
      >
        {options.map((opt) => (
          <Select.Option key={opt} value={opt}>
            {opt}
          </Select.Option>
        ))}
      </Select>
    );
  }

  // ---- textarea / json ----
  if (fieldType === 'textarea' || fieldType === 'json') {
    const isJson = fieldType === 'json';
    return (
      <TextArea
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        placeholder={
          placeholder ??
          (isJson ? `请输入${displayName}（JSON 格式）` : `请输入${displayName}`)
        }
        rows={isJson ? 6 : 4}
      />
    );
  }

  // fallback
  return (
    <Input
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
      disabled={disabled}
      placeholder={placeholder ?? `请输入${displayName}`}
    />
  );
};

export default DynamicFieldRenderer;
