import React, {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import dayjs, { type Dayjs } from 'dayjs';
import {
  Check,
  CaretDown as ChevronDown,
  CircleNotch as Loader2,
  MagnifyingGlass as Search,
  X,
} from '@phosphor-icons/react';
import { cn } from '../../lib/utils';

type NamePath = string | number | Array<string | number>;
type AnyRecord = Record<string, any>;

type Rule = {
  required?: boolean;
  message?: string;
  pattern?: RegExp;
  min?: number;
  max?: number;
  type?: 'string' | 'number' | 'array' | 'email';
  validator?: (_rule: Rule, value: any) => void | Promise<void>;
};

type RuleFactory = (form: FormInstance<any>) => Rule;
type FieldRule = Rule | RuleFactory;

type FieldMeta = {
  name: Array<string | number>;
  rules?: FieldRule[];
  initialValue?: any;
};

type Subscriber = () => void;

export interface FormInstance<TValues = any> {
  getFieldValue: (name: NamePath) => any;
  getFieldsValue: (_all?: boolean) => TValues;
  setFieldsValue: (values: Partial<TValues> | AnyRecord) => void;
  resetFields: (names?: NamePath[]) => void;
  validateFields: (names?: NamePath[]) => Promise<TValues>;
  setFieldValue: (name: NamePath, value: any) => void;
  submit: () => void;
  __internal: {
    registerField: (meta: FieldMeta) => () => void;
    getErrors: (name: NamePath) => string[];
    subscribe: (subscriber: Subscriber) => () => void;
    setSubmitHandler: (handler?: (values: TValues) => void | Promise<void>) => void;
    setInitialValues: (values?: AnyRecord) => void;
  };
}

type FormContextValue = {
  form: FormInstance<any>;
};

const FormContext = createContext<FormContextValue | null>(null);
const FormListContext = createContext<Array<string | number>>([]);

function toPath(name: NamePath | undefined): Array<string | number> {
  if (name === undefined) {
    return [];
  }
  return Array.isArray(name) ? name : [name];
}

function pathKey(name: NamePath | undefined) {
  return toPath(name).join('.');
}

function resolveName(name: NamePath | undefined, prefix: Array<string | number>) {
  if (name === undefined) {
    return undefined;
  }
  if (!prefix.length) {
    return name;
  }
  return [...prefix, ...toPath(name)];
}

function getIn(source: any, name: NamePath | undefined) {
  const path = toPath(name);
  if (!path.length) {
    return source;
  }
  return path.reduce((acc, key) => (acc == null ? undefined : acc[key]), source);
}

function setIn(source: AnyRecord, name: NamePath, value: any) {
  const path = toPath(name);
  if (!path.length) {
    return;
  }
  let cursor: any = source;
  path.forEach((key, index) => {
    if (index === path.length - 1) {
      cursor[key] = value;
      return;
    }
    const nextKey = path[index + 1];
    if (cursor[key] == null || typeof cursor[key] !== 'object') {
      cursor[key] = typeof nextKey === 'number' ? [] : {};
    }
    cursor = cursor[key];
  });
}

function unsetIn(source: AnyRecord, name: NamePath) {
  const path = toPath(name);
  if (!path.length) {
    return;
  }
  let cursor: any = source;
  for (let index = 0; index < path.length - 1; index += 1) {
    cursor = cursor?.[path[index]];
    if (cursor == null) {
      return;
    }
  }
  delete cursor[path[path.length - 1]];
}

function cloneDeep<T>(value: T): T {
  if (value == null || typeof value !== 'object') {
    return value;
  }
  if (dayjs.isDayjs(value)) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneDeep(item)) as T;
  }
  const next: AnyRecord = {};
  Object.entries(value as AnyRecord).forEach(([key, item]) => {
    next[key] = cloneDeep(item);
  });
  return next as T;
}

function deepMerge(target: AnyRecord, source: AnyRecord) {
  Object.entries(source || {}).forEach(([key, value]) => {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !dayjs.isDayjs(value)
    ) {
      target[key] = deepMerge({ ...(target[key] || {}) }, value);
    } else {
      target[key] = value;
    }
  });
  return target;
}

function isEmpty(value: any) {
  return (
    value === undefined ||
    value === null ||
    value === '' ||
    (Array.isArray(value) && value.length === 0)
  );
}

function normalizeRule(rule: FieldRule, form: FormInstance<any>): Rule {
  return typeof rule === 'function' ? rule(form) : rule;
}

function createFormInstance<TValues = any>(): FormInstance<TValues> {
  let values: AnyRecord = {};
  let initialValues: AnyRecord = {};
  let fields = new Map<string, FieldMeta>();
  let errors = new Map<string, string[]>();
  let subscribers = new Set<Subscriber>();
  let submitHandler: ((values: TValues) => void | Promise<void>) | undefined;

  const notify = () => subscribers.forEach((subscriber) => subscriber());

  const form: FormInstance<TValues> = {
    getFieldValue: (name) => getIn(values, name),
    getFieldsValue: () => cloneDeep(values) as TValues,
    setFieldValue: (name, value) => {
      setIn(values, name, value);
      errors.delete(pathKey(name));
      notify();
    },
    setFieldsValue: (nextValues) => {
      values = deepMerge({ ...values }, nextValues as AnyRecord);
      notify();
    },
    resetFields: (names) => {
      if (!names?.length) {
        values = cloneDeep(initialValues);
        errors.clear();
        notify();
        return;
      }
      names.forEach((name) => {
        const initialValue = getIn(initialValues, name);
        if (initialValue === undefined) {
          unsetIn(values, name);
        } else {
          setIn(values, name, cloneDeep(initialValue));
        }
        errors.delete(pathKey(name));
      });
      notify();
    },
    validateFields: async (names) => {
      const nameKeys = names?.map(pathKey);
      const nextErrors = new Map(errors);
      const errorFields: Array<{ name: Array<string | number>; errors: string[] }> = [];
      const metas = Array.from(fields.values()).filter((meta) =>
        nameKeys ? nameKeys.includes(pathKey(meta.name)) : true
      );

      for (const meta of metas) {
        const value = getIn(values, meta.name);
        const fieldErrors: string[] = [];
        const rules = meta.rules || [];
        for (const rawRule of rules) {
          const rule = normalizeRule(rawRule, form);
          const message = rule.message || '请检查该字段';
          if (rule.required && isEmpty(value)) {
            fieldErrors.push(message);
            break;
          }
          if (isEmpty(value)) {
            continue;
          }
          if (rule.type === 'email' && typeof value === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
            fieldErrors.push(message);
            break;
          }
          if (rule.type === 'number' && typeof value === 'number') {
            if (rule.min !== undefined && value < rule.min) {
              fieldErrors.push(message);
              break;
            }
            if (rule.max !== undefined && value > rule.max) {
              fieldErrors.push(message);
              break;
            }
          }
          if (rule.type === 'array' && Array.isArray(value)) {
            if (rule.min !== undefined && value.length < rule.min) {
              fieldErrors.push(message);
              break;
            }
            if (rule.max !== undefined && value.length > rule.max) {
              fieldErrors.push(message);
              break;
            }
          }
          if (typeof value === 'string') {
            if (rule.min !== undefined && value.length < rule.min) {
              fieldErrors.push(message);
              break;
            }
            if (rule.max !== undefined && value.length > rule.max) {
              fieldErrors.push(message);
              break;
            }
          }
          if (rule.pattern && typeof value === 'string' && !rule.pattern.test(value)) {
            fieldErrors.push(message);
            break;
          }
          if (rule.validator) {
            try {
              await rule.validator(rule, value);
            } catch (error: any) {
              fieldErrors.push(error?.message || message);
              break;
            }
          }
        }

        const key = pathKey(meta.name);
        if (fieldErrors.length) {
          nextErrors.set(key, fieldErrors);
          errorFields.push({ name: meta.name, errors: fieldErrors });
        } else {
          nextErrors.delete(key);
        }
      }

      errors = nextErrors;
      notify();

      if (errorFields.length) {
        return Promise.reject({ errorFields });
      }
      return cloneDeep(values) as TValues;
    },
    submit: () => {
      form.validateFields().then((validatedValues) => {
        submitHandler?.(validatedValues);
      });
    },
    __internal: {
      registerField: (meta) => {
        const key = pathKey(meta.name);
        fields.set(key, meta);
        if (meta.initialValue !== undefined && getIn(values, meta.name) === undefined) {
          setIn(values, meta.name, cloneDeep(meta.initialValue));
        }
        return () => {
          fields.delete(key);
          errors.delete(key);
        };
      },
      getErrors: (name) => errors.get(pathKey(name)) || [],
      subscribe: (subscriber) => {
        subscribers.add(subscriber);
        return () => {
          subscribers.delete(subscriber);
        };
      },
      setSubmitHandler: (handler) => {
        submitHandler = handler;
      },
      setInitialValues: (nextInitialValues) => {
        initialValues = cloneDeep(nextInitialValues || {});
        values = deepMerge(cloneDeep(initialValues), values);
        notify();
      },
    },
  };

  return form;
}

function useForceSubscribe(form?: FormInstance | null) {
  const [, setVersion] = useState(0);
  useEffect(() => {
    if (!form) {
      return undefined;
    }
    return form.__internal.subscribe(() => setVersion((value) => value + 1));
  }, [form]);
}

function useOptionalControlled<T>(controlled: T | undefined, defaultValue: T, onChange?: (value: T, ...args: any[]) => void) {
  const [inner, setInner] = useState<T>(defaultValue);
  const value = controlled === undefined ? inner : controlled;
  const setValue = useCallback(
    (nextValue: T, ...args: any[]) => {
      if (controlled === undefined) {
        setInner(nextValue);
      }
      onChange?.(nextValue, ...args);
    },
    [controlled, onChange]
  );
  return [value, setValue] as const;
}

type FormProps<TValues = any> = {
  form?: FormInstance<TValues>;
  layout?: 'vertical' | 'horizontal' | 'inline';
  initialValues?: Partial<TValues>;
  onFinish?: (values: TValues) => void | Promise<void>;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  size?: 'small' | 'middle' | 'large';
  preserve?: boolean;
};

type FormItemProps = {
  name?: NamePath;
  label?: React.ReactNode;
  rules?: FieldRule[];
  initialValue?: any;
  valuePropName?: string;
  extra?: React.ReactNode;
  tooltip?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  noStyle?: boolean;
  shouldUpdate?: boolean | ((previous: AnyRecord, current: AnyRecord) => boolean);
  dependencies?: NamePath[];
  children?: React.ReactNode | ((form: FormInstance<any>) => React.ReactNode);
};

function getValueFromEvent(eventOrValue: any, valuePropName: string) {
  if (eventOrValue && eventOrValue.target) {
    return valuePropName === 'checked' ? eventOrValue.target.checked : eventOrValue.target.value;
  }
  return eventOrValue;
}

function FormItem({
  name,
  label,
  rules,
  initialValue,
  valuePropName = 'value',
  extra,
  tooltip,
  className,
  style,
  noStyle,
  shouldUpdate,
  children,
}: FormItemProps) {
  const context = useContext(FormContext);
  const listPrefix = useContext(FormListContext);
  const form = context?.form;
  useForceSubscribe(form);
  const resolvedName = form ? resolveName(name, listPrefix) : undefined;
  const key = pathKey(resolvedName);

  useEffect(() => {
    if (!form || !resolvedName) {
      return undefined;
    }
    return form.__internal.registerField({
      name: toPath(resolvedName),
      rules,
      initialValue,
    });
  }, [form, key, initialValue, rules]);

  if (!form) {
    return <>{typeof children === 'function' ? null : children}</>;
  }

  if (typeof children === 'function') {
    return <>{children(form)}</>;
  }

  let control = children;
  const errors = resolvedName ? form.__internal.getErrors(resolvedName) : [];
  const required = rules?.some((rawRule) => normalizeRule(rawRule, form).required);

  if (resolvedName && isValidElement(children)) {
    const currentValue = form.getFieldValue(resolvedName);
    const childProps = children.props as AnyRecord;
    const previousOnChange = childProps.onChange;
    control = cloneElement(children as React.ReactElement<AnyRecord>, {
      [valuePropName]: currentValue ?? (valuePropName === 'checked' ? false : ''),
      onChange: (next: any, ...args: any[]) => {
        const nextValue = getValueFromEvent(next, valuePropName);
        form.setFieldValue(resolvedName, nextValue);
        previousOnChange?.(next, ...args);
      },
    });
  }

  if (noStyle || shouldUpdate) {
    return <>{control}</>;
  }

  return (
    <div className={cn('space-y-1.5', className)} style={style}>
      {label && (
        <label className="flex min-h-5 items-center gap-1 text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#2d3139]">
          {required && <span className="text-[#ed1912]">*</span>}
          <span>{label}</span>
          {tooltip && <span className="text-[#8d95a5]" title={String(tooltip)}>?</span>}
        </label>
      )}
      {control}
      {extra && <div className="text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">{extra}</div>}
      {errors.length > 0 && (
        <div className="text-[12px] leading-4 tracking-[-0.24px] text-[#ed1912]">{errors[0]}</div>
      )}
    </div>
  );
}

type FormListField = {
  key: number;
  name: number;
};

function FormList({
  name,
  children,
}: {
  name: NamePath;
  children: (
    fields: FormListField[],
    operation: { add: (defaultValue?: any) => void; remove: (index: number) => void }
  ) => React.ReactNode;
}) {
  const context = useContext(FormContext);
  const listPrefix = useContext(FormListContext);
  const form = context?.form;
  useForceSubscribe(form);

  if (!form) {
    return null;
  }

  const resolvedName = resolveName(name, listPrefix) || name;
  const listValue = form.getFieldValue(resolvedName);
  const items = Array.isArray(listValue) ? listValue : [];
  const fields = items.map((_item, index) => ({ key: index, name: index }));

  return (
    <FormListContext.Provider value={toPath(resolvedName)}>
      {children(fields, {
        add: (defaultValue = {}) => {
          form.setFieldValue(resolvedName, [...items, defaultValue]);
        },
        remove: (index) => {
          form.setFieldValue(resolvedName, items.filter((_item, itemIndex) => itemIndex !== index));
        },
      })}
    </FormListContext.Provider>
  );
}

function InnerForm<TValues = AnyRecord>({
  form: formProp,
  layout = 'vertical',
  initialValues,
  onFinish,
  children,
  className,
  style,
}: FormProps<TValues>) {
  const [internalForm] = useState(() => createFormInstance<TValues>());
  const form = formProp || internalForm;

  useEffect(() => {
    form.__internal.setInitialValues(initialValues as AnyRecord | undefined);
  }, [form, initialValues]);

  useEffect(() => {
    form.__internal.setSubmitHandler(onFinish);
  }, [form, onFinish]);

  return (
    <FormContext.Provider value={{ form }}>
      <form
        className={cn(
          layout === 'vertical' && 'space-y-4',
          layout === 'inline' && 'flex flex-wrap items-end gap-3',
          className
        )}
        style={style}
        onSubmit={(event) => {
          event.preventDefault();
          form.submit();
        }}
      >
        {children}
      </form>
    </FormContext.Provider>
  );
}

type FormComponent = typeof InnerForm & {
  Item: typeof FormItem;
  List: typeof FormList;
  useForm: <TValues = any>() => [FormInstance<TValues>];
  useFormInstance: () => FormInstance<any>;
  useWatch: (name: NamePath, form?: FormInstance<any>) => any;
};

export const Form = InnerForm as FormComponent;

Form.Item = FormItem;
Form.List = FormList;
Form.useForm = function useForm<TValues = any>() {
  const [form] = useState(() => createFormInstance<TValues>());
  return [form];
};
Form.useFormInstance = function useFormInstance() {
  const context = useContext(FormContext);
  if (!context) {
    throw new Error('Form.useFormInstance must be used inside Form');
  }
  return context.form;
};
Form.useWatch = function useWatch(name: NamePath, formArg?: FormInstance<any>) {
  const context = useContext(FormContext);
  const form = formArg || context?.form;
  const [value, setValue] = useState(() => form?.getFieldValue(name));
  useEffect(() => {
    if (!form) {
      return undefined;
    }
    return form.__internal.subscribe(() => setValue(form.getFieldValue(name)));
  }, [form, pathKey(name)]);
  return value;
};

type BaseInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> & {
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  allowClear?: boolean;
  addonBefore?: React.ReactNode;
  onPressEnter?: () => void;
  size?: 'small' | 'middle' | 'large' | string;
};

const inputClassName =
  'h-9 w-full rounded-[12px] border border-[#e2e4e8] bg-white px-3 text-[14px] leading-[22px] tracking-[-0.28px] text-[#2d3139] shadow-none transition-colors placeholder:text-[#8d95a5] hover:border-[#c6cad2] focus:border-[#8d95a5] focus:outline-none focus:ring-[3px] focus:ring-[#5837fb]/10 disabled:cursor-not-allowed disabled:bg-[#f7f8fa] disabled:text-[#8d95a5]';

const InputBase = React.forwardRef<HTMLInputElement, BaseInputProps>(
  ({ className, prefix, suffix, allowClear, addonBefore, onPressEnter, onKeyDown, value, onChange, size: _size, ...props }, ref) => {
    const inputElement = (
      <input
        ref={ref}
        className={cn(inputClassName, prefix && 'pl-9', (suffix || allowClear) && 'pr-9', className)}
        value={value as any}
        onChange={onChange}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === 'Enter') {
            onPressEnter?.();
          }
        }}
        {...props}
      />
    );

    if (addonBefore) {
      return (
        <div className="flex w-full items-center">
          <span className="inline-flex h-9 items-center rounded-l-[12px] border border-r-0 border-[#e2e4e8] bg-[#f7f8fa] px-3 text-[12px] leading-4 tracking-[-0.24px] text-[#5a6272]">
            {addonBefore}
          </span>
          {cloneElement(inputElement, { className: cn(inputElement.props.className, 'rounded-l-none') })}
        </div>
      );
    }

    if (prefix || suffix || allowClear) {
      return (
        <div className="relative flex w-full items-center">
          {prefix && <span className="absolute left-3 z-10 text-[#8d95a5]">{prefix}</span>}
          {inputElement}
          {allowClear && value ? (
            <button
              type="button"
              className="absolute right-2 inline-flex h-6 w-6 items-center justify-center rounded-[10px] text-[#8d95a5] hover:bg-[#f1f2f4] hover:text-[#5a6272]"
              onClick={() => {
                const event = { target: { value: '' } } as React.ChangeEvent<HTMLInputElement>;
                onChange?.(event);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : suffix ? (
            <span className="absolute right-3 text-[#8d95a5]">{suffix}</span>
          ) : null}
        </div>
      );
    }
    return (
      inputElement
    );
  }
);
InputBase.displayName = 'Input';

type TextAreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  showCount?: boolean;
};

const TextArea = React.forwardRef<HTMLTextAreaElement, TextAreaProps>(
  ({ className, rows = 4, showCount, value, maxLength, ...props }, ref) => (
    <div className="w-full">
      <textarea
        ref={ref}
        rows={rows}
        className={cn(
          'w-full rounded-[12px] border border-[#e2e4e8] bg-white px-3 py-2 text-[14px] leading-[22px] tracking-[-0.28px] text-[#2d3139] shadow-none transition-colors placeholder:text-[#8d95a5] hover:border-[#c6cad2] focus:border-[#8d95a5] focus:outline-none focus:ring-[3px] focus:ring-[#5837fb]/10 disabled:cursor-not-allowed disabled:bg-[#f7f8fa] disabled:text-[#8d95a5]',
          className
        )}
        value={value as any}
        maxLength={maxLength}
        {...props}
      />
      {showCount && maxLength && (
        <div className="mt-1 text-right text-[11px] leading-[14px] tracking-[-0.22px] text-[#8d95a5]">
          {String(value || '').length}/{maxLength}
        </div>
      )}
    </div>
  )
);
TextArea.displayName = 'TextArea';

type SearchInputProps = BaseInputProps & {
  onSearch?: (value: string) => void;
  enterButton?: React.ReactNode;
  loading?: boolean;
};

function SearchInput({ onSearch, enterButton, onKeyDown, loading, ...props }: SearchInputProps) {
  const [value, setValue] = useOptionalControlled<string>(
    props.value as string | undefined,
    (props.defaultValue as string) || '',
    (nextValue) => props.onChange?.({ target: { value: nextValue } } as React.ChangeEvent<HTMLInputElement>)
  );
  return (
    <div className="flex w-full items-center gap-2">
      <InputBase
        {...props}
        value={value}
        suffix={<Search className="h-4 w-4" />}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === 'Enter') {
            onSearch?.(value);
          }
        }}
      />
      {enterButton && (
        <button
          type="button"
          disabled={loading}
          className="inline-flex h-9 items-center gap-2 rounded-[12px] bg-[#17191d] px-3 text-[13px] font-medium leading-5 tracking-[-0.26px] text-white shadow-none hover:bg-[#2d3139] disabled:opacity-60"
          onClick={() => onSearch?.(value)}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {enterButton === true ? '搜索' : enterButton}
        </button>
      )}
    </div>
  );
}

export const Input = InputBase as typeof InputBase & {
  TextArea: typeof TextArea;
  Password: typeof InputBase;
  Search: typeof SearchInput;
};
Input.TextArea = TextArea;
Input.Password = React.forwardRef<HTMLInputElement, BaseInputProps>((props, ref) => (
  <InputBase ref={ref} type="password" {...props} />
));
Input.Password.displayName = 'Input.Password';
Input.Search = SearchInput;

type InputNumberProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'size'> & {
  value?: number | null;
  onChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  addonAfter?: React.ReactNode;
};

export function InputNumber({ value, onChange, className, style, addonAfter, precision, ...props }: InputNumberProps) {
  return (
    <div className={cn('flex w-full items-center', addonAfter && 'rounded-[12px]')} style={style}>
      <input
        type="number"
        className={cn(inputClassName, addonAfter && 'rounded-r-none', className)}
        value={value ?? ''}
        onChange={(event) => {
          const raw = event.target.value;
          const parsed = raw === '' ? null : Number(raw);
          if (parsed == null || Number.isNaN(parsed)) {
            onChange?.(null);
          } else {
            onChange?.(precision === 0 ? Math.trunc(parsed) : parsed);
          }
        }}
        {...props}
      />
      {addonAfter && (
        <span className="inline-flex h-9 items-center rounded-r-[12px] border border-l-0 border-[#e2e4e8] bg-[#f7f8fa] px-3 text-[12px] leading-4 tracking-[-0.24px] text-[#5a6272]">
          {addonAfter}
        </span>
      )}
    </div>
  );
}

type CardProps = {
  title?: React.ReactNode;
  extra?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  size?: 'small' | 'default';
  bodyStyle?: React.CSSProperties;
  styles?: { body?: React.CSSProperties };
  loading?: boolean;
  hoverable?: boolean;
  onClick?: React.MouseEventHandler<HTMLElement>;
};

export function Card({
  title,
  extra,
  children,
  className,
  style,
  size,
  bodyStyle,
  styles,
  loading,
  hoverable,
  onClick,
}: CardProps) {
  const hasHeader = title || extra;

  return (
    <section
      className={cn(
        'min-w-0 overflow-hidden rounded-[16px] border border-[#f1f2f4] bg-white text-[#2d3139] shadow-[0_2px_20px_rgba(41,37,100,0.06)]',
        hoverable && 'cursor-pointer transition-colors hover:border-[#c6cad2] hover:bg-[#fafafa]',
        className
      )}
      style={style}
      onClick={onClick}
    >
      {hasHeader && (
        <div className="flex min-h-11 items-center justify-between gap-3 border-b border-[#f1f2f4] px-4 py-3">
          <div className="min-w-0 flex-1 text-[16px] font-medium leading-6 tracking-[-0.32px] text-[#000000]">
            {title}
          </div>
          {extra && <div className="shrink-0">{extra}</div>}
        </div>
      )}
      <div
        className={cn(
          size === 'small' ? 'p-3' : 'p-4',
          !hasHeader && size === 'small' && 'p-3',
          loading && 'opacity-70'
        )}
        style={{ ...bodyStyle, ...styles?.body }}
      >
        {children}
      </div>
    </section>
  );
}

export function ConfigProvider({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

export function Spin({
  size,
  tip,
  description,
  indicator,
  spinning = true,
  children,
  className,
  style,
}: {
  size?: 'small' | 'default' | 'large';
  tip?: React.ReactNode;
  description?: React.ReactNode;
  indicator?: React.ReactNode;
  spinning?: boolean;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  const content = (
    <div className={cn('inline-flex items-center justify-center gap-2 text-[#8d95a5]', className)} style={style}>
      {indicator || <Loader2 className={cn('animate-spin text-[#8d95a5]', size === 'large' ? 'h-8 w-8' : 'h-5 w-5')} />}
      {(tip || description) && <span className="text-[13px] leading-5 tracking-[-0.26px] text-[#8d95a5]">{tip || description}</span>}
    </div>
  );
  if (children) {
    if (!spinning) {
      return <>{children}</>;
    }
    return (
      <div className="relative">
        <div className="opacity-60">{children}</div>
        <div className="absolute inset-0 flex items-center justify-center bg-white/60">
          {content}
        </div>
      </div>
    );
  }
  return (
    content
  );
}

type SkeletonProps = {
  loading?: boolean;
  active?: boolean;
  paragraph?: { rows?: number };
  children?: React.ReactNode;
  className?: string;
};

export function Skeleton({ loading = true, children, className, paragraph }: SkeletonProps) {
  if (!loading) {
    return <>{children}</>;
  }
  const rows = paragraph?.rows || 3;
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="h-4 animate-pulse rounded-[8px] bg-[#f1f2f4]"
          style={{ width: index === 0 ? '66%' : index === rows - 1 ? '50%' : '100%' }}
        />
      ))}
    </div>
  );
}

export function Divider({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('my-4 flex items-center gap-3 text-[12px] font-medium leading-4 tracking-[-0.24px] text-[#8d95a5]', className)}>
      <span className="h-px flex-1 bg-[#f1f2f4]" />
      {children && <span>{children}</span>}
      <span className="h-px flex-1 bg-[#f1f2f4]" />
    </div>
  );
}

type BadgeStatus = 'success' | 'error' | 'processing' | 'default' | 'warning';

export function Badge({ status = 'default', text, style, className }: { status?: BadgeStatus; text?: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  const color = {
    success: 'bg-emerald-500',
    error: 'bg-red-500',
    processing: 'bg-[#5837fb]',
    warning: 'bg-[#cc9900]',
    default: 'bg-[#c6cad2]',
  }[status];
  return (
    <span className={cn('inline-flex items-center gap-2 text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272]', className)} style={style}>
      <span className={cn('h-2 w-2 rounded-full', color)} />
      {text}
    </span>
  );
}

export function Progress({
  percent = 0,
  format,
}: {
  percent?: number;
  status?: 'success' | 'exception' | 'active' | 'normal';
  format?: (percent?: number) => React.ReactNode;
}) {
  const safePercent = Math.max(0, Math.min(100, percent));
  return (
    <div className="flex items-center gap-3">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#f1f2f4]">
        <div className="h-full rounded-full bg-[#5837fb] transition-all" style={{ width: `${safePercent}%` }} />
      </div>
      <span className="shrink-0 text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">{format ? format(safePercent) : `${safePercent}%`}</span>
    </div>
  );
}

export function Tooltip({ title, children }: { title?: React.ReactNode; children?: React.ReactNode }) {
  if (isValidElement(children)) {
    return cloneElement(children as React.ReactElement<AnyRecord>, { title: typeof title === 'string' ? title : undefined });
  }
  return <span title={typeof title === 'string' ? title : undefined}>{children}</span>;
}

export function Pagination({
  current = 1,
  total = 0,
  pageSize = 10,
  onChange,
}: {
  current?: number;
  total?: number;
  pageSize?: number;
  showSizeChanger?: boolean;
  showQuickJumper?: boolean;
  pageSizeOptions?: Array<string | number>;
  showTotal?: (total: number, range: [number, number]) => React.ReactNode;
  onChange?: (page: number, pageSize: number) => void;
  onShowSizeChange?: (page: number, pageSize: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-end gap-2">
      <Button size="small" disabled={current <= 1} onClick={() => onChange?.(current - 1, pageSize)}>上一页</Button>
      <span className="rounded-[10px] bg-[#17191d] px-3 py-1 text-[13px] font-medium leading-5 tracking-[-0.26px] text-white">{current}</span>
      <Button size="small" disabled={current >= pageCount} onClick={() => onChange?.(current + 1, pageSize)}>下一页</Button>
    </div>
  );
}

export function Statistic({ title, value, prefix, valueStyle }: { title?: React.ReactNode; value?: React.ReactNode; prefix?: React.ReactNode; valueStyle?: React.CSSProperties }) {
  return (
    <div>
      <div className="text-[12px] font-medium leading-4 tracking-[-0.24px] text-[#8d95a5]">{title}</div>
      <div className="mt-2 flex items-center gap-2 text-[20px] font-medium leading-7 tracking-[-0.4px] text-[#000000]" style={valueStyle}>
        {prefix}
        <span>{value}</span>
      </div>
    </div>
  );
}

export function Row({ gutter, className, children }: { gutter?: number | [number, number]; className?: string; children?: React.ReactNode }) {
  const gap = Array.isArray(gutter) ? gutter[1] || gutter[0] : gutter;
  return <div className={cn('grid grid-cols-12', className)} style={{ gap }}>{children}</div>;
}

export function Col({ span = 12, className, children }: { span?: number; className?: string; children?: React.ReactNode }) {
  return <div className={cn(className)} style={{ gridColumn: `span ${Math.min(12, Math.max(1, Math.ceil(span / 2)))} / span ${Math.min(12, Math.max(1, Math.ceil(span / 2)))}` }}>{children}</div>;
}

type LayoutComponent = ((props: React.HTMLAttributes<HTMLDivElement>) => React.ReactElement) & {
  Header: typeof LayoutHeader;
  Sider: typeof LayoutSider;
  Content: typeof LayoutContent;
};

function LayoutBase({ className, style, children }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={className} style={style}>{children}</div>;
}

function LayoutHeader({ className, style, children }: React.HTMLAttributes<HTMLElement>) {
  return <header className={className} style={style}>{children}</header>;
}

function LayoutContent({ className, style, children }: React.HTMLAttributes<HTMLElement>) {
  return <main className={className} style={style}>{children}</main>;
}

function LayoutSider({
  collapsed,
  collapsedWidth = 68,
  width = 213,
  className,
  style,
  children,
}: React.HTMLAttributes<HTMLElement> & {
  collapsible?: boolean;
  collapsed?: boolean;
  collapsedWidth?: number;
  width?: number;
  trigger?: React.ReactNode;
  theme?: string;
  breakpoint?: string;
  onCollapse?: (collapsed: boolean) => void;
  onBreakpoint?: (broken: boolean) => void;
}) {
  return (
    <aside
      className={className}
      data-collapsed={collapsed ? 'true' : 'false'}
      style={{ width: collapsed ? collapsedWidth : width, ...style }}
    >
      {children}
    </aside>
  );
}

export const Layout = LayoutBase as LayoutComponent;
Layout.Header = LayoutHeader;
Layout.Sider = LayoutSider;
Layout.Content = LayoutContent;

export type MenuProps = {
  items?: MenuItemCompat[];
  selectedKeys?: string[];
  openKeys?: string[];
  onClick?: (info: { key: string }) => void;
  onOpenChange?: (keys: string[]) => void;
  className?: string;
  mode?: string;
  theme?: string;
};

export type MenuItemCompat = {
  key?: React.Key;
  icon?: React.ReactNode;
  label?: React.ReactNode;
  children?: MenuItemCompat[];
  type?: 'group';
};

function MenuItemView({
  item,
  depth,
  selectedKeys,
  openKeys,
  onClick,
  onOpenChange,
}: {
  item: MenuItemCompat;
  depth: number;
  selectedKeys: string[];
  openKeys: string[];
  onClick?: (info: { key: string }) => void;
  onOpenChange?: (keys: string[]) => void;
}) {
  const key = item.key == null ? '' : String(item.key);
  const hasChildren = !!item.children?.length;
  const selected = selectedKeys.includes(key);
  const open = openKeys.includes(key);

  if (item.type === 'group') {
    return (
      <div>
        <div className="px-3 pb-2 pt-4 text-[11px] font-medium leading-[14px] tracking-[-0.22px] text-[#8d95a5]">{item.label}</div>
        <div className="space-y-1">{item.children?.map((child) => <MenuItemView key={String(child.key)} item={child} depth={depth} selectedKeys={selectedKeys} openKeys={openKeys} onClick={onClick} onOpenChange={onOpenChange} />)}</div>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        className={cn(
          'relative flex h-9 w-full items-center gap-2.5 rounded-[12px] px-3 text-left text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#5a6272] transition-colors hover:bg-[#f1f2f4] hover:text-[#2d3139]',
          selected && 'bg-[#eef5ff] text-[#0f80f0]',
          depth > 0 && 'pl-8 text-[13px]'
        )}
        onClick={() => {
          if (hasChildren) {
            const nextKeys = open ? openKeys.filter((value) => value !== key) : [...openKeys, key];
            onOpenChange?.(nextKeys);
            return;
          }
          onClick?.({ key });
        }}
      >
        {item.icon && <span className={cn('shrink-0 text-[#5a6272]', selected && 'text-[#0f80f0]')}>{item.icon}</span>}
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {hasChildren && <ChevronDown className={cn('h-4 w-4 text-[#8d95a5] transition-transform', open && 'rotate-180')} />}
      </button>
      {hasChildren && open && (
        <div className="space-y-1 py-1">
          {item.children?.map((child) => <MenuItemView key={String(child.key)} item={child} depth={depth + 1} selectedKeys={selectedKeys} openKeys={openKeys} onClick={onClick} onOpenChange={onOpenChange} />)}
        </div>
      )}
    </div>
  );
}

export function Menu({ items = [], selectedKeys = [], openKeys = [], onClick, onOpenChange, className }: MenuProps) {
  return (
    <nav className={cn('space-y-1 bg-white', className)}>
      {items.map((item, index) => (
        <MenuItemView key={String(item.key || index)} item={item} depth={0} selectedKeys={selectedKeys} openKeys={openKeys} onClick={onClick} onOpenChange={onOpenChange} />
      ))}
    </nav>
  );
}

export function Avatar({ icon, style, className }: { icon?: React.ReactNode; style?: React.CSSProperties; className?: string }) {
  return (
    <span className={cn('inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#17191d] text-white', className)} style={style}>
      {icon}
    </span>
  );
}

type DescriptionsProps = {
  column?: number;
  bordered?: boolean;
  size?: 'small' | 'middle' | 'default';
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

type DescriptionItemProps = {
  label?: React.ReactNode;
  children?: React.ReactNode;
  span?: number;
  className?: string;
  style?: React.CSSProperties;
};

function DescriptionItem({ label, children, span, className, style }: DescriptionItemProps) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-[12px] border border-[#f1f2f4] bg-[#fafafa] px-3 py-2.5',
        className
      )}
      style={{
        gridColumn: span ? `span ${span} / span ${span}` : undefined,
        ...style,
      }}
    >
      {label && (
        <div className="mb-1 text-[11px] font-medium leading-[14px] tracking-[-0.22px] text-[#8d95a5]">
          {label}
        </div>
      )}
      <div className="min-w-0 break-words text-[13px] leading-5 tracking-[-0.26px] text-[#2d3139]">
        {children ?? '-'}
      </div>
    </div>
  );
}

type DescriptionsComponent = ((props: DescriptionsProps) => React.ReactElement) & {
  Item: typeof DescriptionItem;
};

export const Descriptions = (({
  column = 1,
  bordered: _bordered,
  size: _size,
  children,
  className,
  style,
}: DescriptionsProps) => (
  <div
    className={cn(
      'grid gap-3',
      column === 1 && 'grid-cols-1',
      column === 2 && 'grid-cols-1 md:grid-cols-2',
      column >= 3 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
      className
    )}
    style={style}
  >
    {children}
  </div>
)) as DescriptionsComponent;

Descriptions.Item = DescriptionItem;

type TabsItem = {
  key: string;
  label: React.ReactNode;
  children?: React.ReactNode;
  disabled?: boolean;
};

type TabsProps = {
  items?: TabsItem[];
  activeKey?: string;
  defaultActiveKey?: string;
  onChange?: (key: string) => void;
  className?: string;
  style?: React.CSSProperties;
  size?: 'small' | 'middle' | 'large';
  tabBarExtraContent?: React.ReactNode;
};

export function Tabs({
  items = [],
  activeKey,
  defaultActiveKey,
  onChange,
  className,
  style,
  size,
  tabBarExtraContent,
}: TabsProps) {
  const [innerKey, setInnerKey] = useState(defaultActiveKey || items[0]?.key);
  const currentKey = activeKey ?? innerKey;
  const activeItem = items.find((item) => item.key === currentKey) || items[0];

  const selectTab = (key: string, disabled?: boolean) => {
    if (disabled) {
      return;
    }
    if (activeKey === undefined) {
      setInnerKey(key);
    }
    onChange?.(key);
  };

  return (
    <div className={cn('min-w-0', className)} style={style}>
      <div className="flex items-center justify-between gap-3 border-b border-[#f1f2f4]">
        <div className="flex min-w-0 gap-1 overflow-x-auto">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={item.disabled}
              className={cn(
                'relative inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-t-[10px] px-3 font-medium tracking-[-0.26px] text-[#8d95a5] transition-colors hover:bg-[#f7f8fa] hover:text-[#2d3139] disabled:cursor-not-allowed disabled:opacity-50',
                size === 'small' ? 'h-8 text-[12px]' : 'h-10 text-[13px]',
                item.key === activeItem?.key && 'text-[#2d3139]'
              )}
              onClick={() => selectTab(item.key, item.disabled)}
            >
              {item.label}
              {item.key === activeItem?.key && (
                <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#5837fb]" />
              )}
            </button>
          ))}
        </div>
        {tabBarExtraContent && <div className="shrink-0">{tabBarExtraContent}</div>}
      </div>
      <div className="pt-4">{activeItem?.children}</div>
    </div>
  );
}

type ButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  type?: 'primary' | 'default' | 'link' | 'text' | string;
  htmlType?: React.ButtonHTMLAttributes<HTMLButtonElement>['type'];
  size?: 'small' | 'middle' | 'large';
  danger?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  href?: string;
  target?: string;
  block?: boolean;
};

export function Button({
  type = 'default',
  htmlType = 'button',
  size = 'middle',
  danger,
  loading,
  icon,
  href,
  target,
  block,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const content = (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </>
  );
  const classes = cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] border text-[13px] font-medium leading-5 tracking-[-0.26px] shadow-none transition-colors focus:outline-none focus:ring-[3px] focus:ring-[#5837fb]/10 disabled:pointer-events-none disabled:opacity-50',
    size === 'small' ? 'h-8 px-2.5 text-[12px]' : size === 'large' ? 'h-10 px-4' : 'h-9 px-3',
    block && 'w-full',
    type === 'primary'
      ? danger
        ? 'border-[#ed1912] bg-[#ed1912] text-white hover:bg-[#be140e]'
        : 'border-[#17191d] bg-[#17191d] text-white hover:bg-[#2d3139]'
      : type === 'link' || type === 'text'
        ? danger
          ? 'h-auto border-transparent bg-transparent px-1 text-[#ed1912] shadow-none hover:bg-[#fde8e8]'
          : 'h-auto border-transparent bg-transparent px-1 text-[#2d3139] shadow-none hover:bg-[#f1f2f4]'
        : danger
          ? 'border-[#fbd1d0] bg-white text-[#ed1912] hover:border-[#f8a3a0] hover:bg-[#fde8e8]'
          : 'border-[#e2e4e8] bg-white text-[#2d3139] hover:border-[#c6cad2] hover:bg-[#f7f8fa]',
    className
  );

  if (href) {
    return (
      <a
        href={disabled ? undefined : href}
        target={target}
        className={classes}
        aria-disabled={disabled}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type={htmlType}
      className={classes}
      disabled={disabled || loading}
      {...props}
    >
      {content}
    </button>
  );
}

type TagProps = {
  color?: string;
  icon?: React.ReactNode;
  closable?: boolean;
  onClose?: () => void;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
};

function tagClasses(color?: string) {
  const normalized = color || 'default';
  if (['green', 'success'].includes(normalized)) return 'border-[#cffcdb] bg-[#e7feed] text-[#0c8030]';
  if (['red', 'error', 'volcano'].includes(normalized)) return 'border-[#fbd1d0] bg-[#fde8e8] text-[#be140e]';
  if (['gold', 'orange', 'warning'].includes(normalized)) return 'border-[#fff2cc] bg-[#fff9e5] text-[#997300]';
  if (['blue', 'processing', 'cyan', 'geekblue'].includes(normalized)) return 'border-[#cfe5fc] bg-[#e7f2fe] text-[#0c66c0]';
  if (normalized === 'purple') return 'border-[#d5cdfe] bg-[#f7f5ff] text-[#5837fb]';
  return 'border-[#e2e4e8] bg-[#f1f2f4] text-[#5a6272]';
}

export function Tag({ color, icon, closable, onClose, className, style, children }: TagProps) {
  return (
    <span
      className={cn(
        'inline-flex min-h-6 items-center gap-1 rounded-[10px] border px-2 py-0.5 text-[12px] font-medium leading-4 tracking-[-0.24px]',
        tagClasses(color),
        className
      )}
      style={style}
    >
      {icon}
      {children}
      {closable && (
        <button
          type="button"
          className="ml-1 rounded-[6px] text-current opacity-60 hover:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            onClose?.();
          }}
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

type SpaceProps = {
  direction?: 'horizontal' | 'vertical';
  orientation?: 'horizontal' | 'vertical';
  size?: 'small' | 'middle' | 'large' | number;
  wrap?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
};

function gapClass(size?: SpaceProps['size']) {
  if (size === 0) return 'gap-0';
  if (size === 'large') return 'gap-4';
  if (size === 'middle') return 'gap-3';
  if (size === 'small') return 'gap-2';
  return 'gap-2';
}

function SpaceBase({ direction, orientation, size = 'small', wrap, className, style, children }: SpaceProps) {
  const resolvedDirection = direction || orientation || 'horizontal';
  return (
    <div
      className={cn(
        'flex',
        resolvedDirection === 'vertical' ? 'flex-col' : 'items-center',
        wrap && 'flex-wrap',
        typeof size === 'number' ? undefined : gapClass(size),
        className
      )}
      style={{ gap: typeof size === 'number' ? size : undefined, ...style }}
    >
      {children}
    </div>
  );
}

type SpaceComponent = typeof SpaceBase & {
  Compact: (props: SpaceProps & { block?: boolean }) => React.ReactElement;
};

export const Space = SpaceBase as SpaceComponent;
Space.Compact = function SpaceCompact({ block, className, style, children }: SpaceProps & { block?: boolean }) {
  return (
    <div className={cn('flex items-center', block && 'w-full', className)} style={style}>
      {children}
    </div>
  );
};

type AlertProps = {
  type?: 'success' | 'info' | 'warning' | 'error';
  showIcon?: boolean;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  message?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  closable?: boolean;
  onClose?: () => void;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  className?: string;
  style?: React.CSSProperties;
};

export function Alert({ type = 'info', icon, title, message, description, action, closable, onClose, onClick, className, style }: AlertProps) {
  const classes = {
    success: 'border-[#cffcdb] bg-[#e7feed] text-[#0c8030]',
    info: 'border-[#e2e4e8] bg-[#f7f8fa] text-[#2d3139]',
    warning: 'border-[#fff2cc] bg-[#fff9e5] text-[#997300]',
    error: 'border-[#fbd1d0] bg-[#fde8e8] text-[#be140e]',
  }[type];

  return (
    <div className={cn('flex items-start justify-between gap-3 rounded-[16px] border px-4 py-3 text-[13px] leading-5 tracking-[-0.26px]', classes, className)} style={style} onClick={onClick}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">
        <div className="font-medium">{title || message}</div>
        {description && <div className="mt-1 text-[12px] leading-4 tracking-[-0.24px] opacity-80">{description}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
      {closable && (
        <button
          type="button"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[10px] opacity-70 hover:bg-white/60 hover:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            onClose?.();
          }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

type EmptyProps = {
  description?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

export function Empty({ description = '暂无数据', children, className, style }: EmptyProps) {
  return (
    <div className={cn('flex min-h-32 flex-col items-center justify-center rounded-[20px] border border-dashed border-[#e2e4e8] bg-[#fafafa] px-4 py-8 text-center', className)} style={style}>
      <div className="text-[13px] leading-5 tracking-[-0.26px] text-[#8d95a5]">{description}</div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

type PopconfirmProps = {
  title?: React.ReactNode;
  description?: React.ReactNode;
  okText?: string;
  cancelText?: string;
  okButtonProps?: { danger?: boolean; disabled?: boolean };
  disabled?: boolean;
  onConfirm?: () => void | Promise<void>;
  children?: React.ReactNode;
};

export function Popconfirm({
  title,
  description,
  okText = '确认',
  cancelText = '取消',
  okButtonProps,
  disabled,
  onConfirm,
  children,
}: PopconfirmProps) {
  return (
    <span
      className="inline-flex"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (disabled) {
          return;
        }
        Modal.confirm({
          title,
          content: description,
          okText,
          cancelText,
          okButtonProps,
          onOk: onConfirm,
        });
      }}
    >
      {children}
    </span>
  );
}

type TimelineItem = {
  color?: string;
  children?: React.ReactNode;
};

export function Timeline({ items = [], className }: { items?: TimelineItem[]; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {items.map((item, index) => (
        <div key={index} className="grid grid-cols-[18px_1fr] gap-3">
          <div className="relative flex justify-center">
            <span
              className={cn(
                'mt-1 h-2.5 w-2.5 rounded-full ring-4',
                item.color === 'green' && 'bg-[#16a34a] ring-[#e7feed]',
                item.color === 'blue' && 'bg-[#5837fb] ring-[#f7f5ff]',
                item.color === 'red' && 'bg-[#ed1912] ring-[#fde8e8]',
                (!item.color || item.color === 'gray') && 'bg-[#c6cad2] ring-[#f7f8fa]'
              )}
            />
            {index < items.length - 1 && <span className="absolute top-5 h-[calc(100%+4px)] w-px bg-[#e2e4e8]" />}
          </div>
          <div className="min-w-0 pb-1 text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272]">{item.children}</div>
        </div>
      ))}
    </div>
  );
}

type DropdownItem = {
  key: string;
  label: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
};

type DropdownProps = {
  trigger?: string[];
  placement?: string;
  menu?: {
    items?: DropdownItem[];
    onClick?: (info: { key: string }) => void | Promise<void>;
  };
  children?: React.ReactNode;
};

export function Dropdown({ menu, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClick<HTMLDivElement>(() => setOpen(false));

  return (
    <div ref={ref} className="relative inline-flex">
      <span onClick={() => setOpen((value) => !value)}>{children}</span>
      {open && (
        <div className="absolute right-0 top-full z-[1050] mt-2 min-w-44 rounded-[16px] border border-[#f1f2f4] bg-white p-2 shadow-[0_2px_20px_rgba(41,37,100,0.06)]">
          {(menu?.items || []).map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={item.disabled}
              className={cn(
                'flex h-8 w-full items-center rounded-[10px] px-2 text-left text-[13px] leading-5 tracking-[-0.26px] text-[#2d3139] hover:bg-[#f1f2f4] disabled:cursor-not-allowed disabled:opacity-50',
                item.danger && 'text-[#ed1912] hover:bg-[#fde8e8]'
              )}
              onClick={async () => {
                await menu?.onClick?.({ key: item.key });
                setOpen(false);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type ListProps<T> = {
  dataSource?: T[];
  renderItem?: (item: T, index: number) => React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  size?: 'small' | 'default' | 'large';
  children?: React.ReactNode;
};

function ListBase<T>({ dataSource, renderItem, children, className, style }: ListProps<T>) {
  if (dataSource && renderItem) {
    return <div className={cn('space-y-2', className)} style={style}>{dataSource.map((item, index) => renderItem(item, index))}</div>;
  }
  return <div className={cn('space-y-2', className)} style={style}>{children}</div>;
}

function ListItem({ children, className, style, onClick }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('rounded-[16px] border border-[#f1f2f4] bg-white px-3 py-2 shadow-[0_2px_20px_rgba(41,37,100,0.04)]', className)} style={style} onClick={onClick}>
      {children}
    </div>
  );
}

export const List = ListBase as typeof ListBase & { Item: typeof ListItem };
List.Item = ListItem;

type StepItem = {
  title?: React.ReactNode;
  description?: React.ReactNode;
};

export function Steps({ current = 0, items = [] }: { current?: number; items?: StepItem[] }) {
  return (
    <div className="flex min-w-0 gap-3 overflow-x-auto">
      {items.map((item, index) => (
        <div key={index} className="flex min-w-36 flex-1 items-start gap-2">
          <div
            className={cn(
              'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-medium leading-4 tracking-[-0.24px]',
              index <= current ? 'border-[#5837fb] bg-[#5837fb] text-white' : 'border-[#e2e4e8] bg-white text-[#8d95a5]'
            )}
          >
            {index + 1}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#2d3139]">{item.title}</div>
            {item.description && <div className="mt-1 text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">{item.description}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

type TextProps = {
  type?: 'secondary' | 'danger' | string;
  strong?: boolean;
  delete?: boolean;
  ellipsis?: boolean | { tooltip?: React.ReactNode };
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
};

function Text({ type, strong, delete: deleted, ellipsis, className, style, children }: TextProps) {
  const Component = strong ? 'strong' : 'span';
  const ellipsisTitle = typeof ellipsis === 'object' && typeof ellipsis.tooltip === 'string' ? ellipsis.tooltip : undefined;
  return (
    <Component
      className={cn(
        type === 'secondary' && 'text-[#8d95a5]',
        type === 'danger' && 'text-[#ed1912]',
        deleted && 'line-through',
        ellipsis && 'inline-block truncate align-bottom',
        className
      )}
      style={style}
      title={ellipsisTitle}
    >
      {children}
    </Component>
  );
}

function Title({
  level = 1,
  className,
  style,
  children,
}: TextProps & { level?: 1 | 2 | 3 | 4 | 5 }) {
  const Component = `h${level}` as React.ElementType;
  return (
    <Component
      className={cn(
        'font-medium tracking-[-0.32px] text-[#000000]',
        level === 1 && 'text-[20px] leading-7',
        level === 2 && 'text-[18px] leading-[26px]',
        level === 3 && 'text-[16px] leading-6',
        level >= 4 && 'text-[14px] leading-[22px]',
        className
      )}
      style={style}
    >
      {children}
    </Component>
  );
}

function Paragraph({ type, className, style, children }: TextProps) {
  return (
    <p className={cn('text-[13px] leading-5 tracking-[-0.26px]', type === 'secondary' && 'text-[#8d95a5]', className)} style={style}>
      {children}
    </p>
  );
}

export const Typography = {
  Text,
  Title,
  Paragraph,
};

type CollapseItem = {
  key: string;
  label: React.ReactNode;
  children?: React.ReactNode;
};

export function Collapse({ items = [] }: { items?: CollapseItem[]; ghost?: boolean }) {
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <details key={item.key} className="rounded-[16px] border border-[#f1f2f4] bg-white shadow-[0_2px_20px_rgba(41,37,100,0.04)]">
          <summary className="cursor-pointer px-3 py-2 text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#2d3139]">{item.label}</summary>
          <div className="border-t border-[#f1f2f4] px-3 py-2">{item.children}</div>
        </details>
      ))}
    </div>
  );
}

export function Popover({
  content,
  children,
  open: controlledOpen,
  onOpenChange,
}: {
  content?: React.ReactNode;
  title?: React.ReactNode;
  trigger?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  const [innerOpen, setInnerOpen] = useState(false);
  const open = controlledOpen ?? innerOpen;
  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (controlledOpen === undefined) {
        setInnerOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [controlledOpen, onOpenChange]
  );
  const ref = useOutsideClick<HTMLDivElement>(() => setOpen(false));
  return (
    <div ref={ref} className="relative inline-flex">
      <span onClick={() => setOpen(!open)}>{children}</span>
      {open && (
        <div className="absolute right-0 top-full z-[1050] mt-2 rounded-[16px] border border-[#f1f2f4] bg-white p-3 shadow-[0_2px_20px_rgba(41,37,100,0.06)]">
          {content}
        </div>
      )}
    </div>
  );
}

type TreeNode = {
  key: React.Key;
  title?: React.ReactNode;
  children?: TreeNode[];
  icon?: React.ReactNode;
};

function TreeNodeView({ node, selectedKeys, onSelect, depth = 0 }: { node: TreeNode; selectedKeys?: React.Key[]; onSelect?: (keys: React.Key[], info: { node: TreeNode }) => void; depth?: number }) {
  const selected = selectedKeys?.includes(node.key);
  return (
    <div>
      <button
        type="button"
        className={cn('flex w-full items-center gap-2 rounded-[12px] px-2 py-1.5 text-left text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272] hover:bg-[#f1f2f4]', selected && 'bg-[#f7f5ff] text-[#5837fb]')}
        style={{ paddingLeft: 8 + depth * 16 }}
        onClick={() => onSelect?.([node.key], { node })}
      >
        {node.icon}
        <span>{node.title}</span>
      </button>
      {node.children?.map((child) => <TreeNodeView key={String(child.key)} node={child} selectedKeys={selectedKeys} onSelect={onSelect} depth={depth + 1} />)}
    </div>
  );
}

export function Tree({
  treeData = [],
  selectedKeys,
  onSelect,
}: {
  treeData?: TreeNode[];
  showIcon?: boolean;
  showLine?: boolean;
  defaultExpandAll?: boolean;
  selectedKeys?: React.Key[];
  onSelect?: (keys: React.Key[], info: { node: TreeNode }) => void;
}) {
  return (
    <div className="space-y-1">
      {treeData.map((node) => <TreeNodeView key={String(node.key)} node={node} selectedKeys={selectedKeys} onSelect={onSelect} />)}
    </div>
  );
}

export type TableColumnType<T = any> = {
  title?: React.ReactNode;
  dataIndex?: keyof T | string;
  key?: string;
  width?: number | string;
  align?: 'left' | 'center' | 'right';
  fixed?: 'left' | 'right' | boolean;
  ellipsis?: boolean;
  sorter?: ((a: T, b: T) => number) | boolean;
  defaultSortOrder?: 'ascend' | 'descend' | null;
  render?: (value: any, record: T, index: number) => React.ReactNode;
};

export type TableColumnsType<T = any> = TableColumnType<T>[];

type TableProps<T = any> = {
  columns?: TableColumnsType<T>;
  dataSource?: T[];
  rowKey?: keyof T | string | ((record: T, index: number) => React.Key);
  loading?: boolean;
  pagination?: false | {
    current?: number;
    total?: number;
    pageSize?: number;
    showSizeChanger?: boolean;
    showQuickJumper?: boolean;
    pageSizeOptions?: Array<string | number>;
    showTotal?: (total: number, range: [number, number]) => React.ReactNode;
    onChange?: (page: number, pageSize: number) => void;
    onShowSizeChange?: (page: number, pageSize: number) => void;
  };
  scroll?: { x?: number | string };
  size?: 'small' | 'middle' | 'large';
  locale?: { emptyText?: React.ReactNode };
  onRow?: (record: T, index: number) => React.HTMLAttributes<HTMLTableRowElement>;
  className?: string;
  style?: React.CSSProperties;
};

function getRowKey<T>(record: T, index: number, rowKey?: TableProps<T>['rowKey']) {
  if (typeof rowKey === 'function') return rowKey(record, index);
  if (typeof rowKey === 'string') return (record as AnyRecord)[rowKey] ?? index;
  return (record as AnyRecord).id ?? index;
}

function getColumnValue<T>(record: T, dataIndex?: keyof T | string) {
  if (!dataIndex) return undefined;
  return (record as AnyRecord)[dataIndex as string];
}

export function Table<T = any>({
  columns = [],
  dataSource = [],
  rowKey,
  loading,
  pagination,
  size = 'middle',
  locale,
  onRow,
  className,
  style,
}: TableProps<T>) {
  const paginationConfig = pagination === false ? undefined : pagination;
  const pageSize = paginationConfig?.pageSize || dataSource.length || 10;
  const [page, setPage] = useState(1);
  const controlledPage = paginationConfig?.current;
  const total = paginationConfig?.total ?? dataSource.length;
  const pageCount = pagination === false ? 1 : Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(controlledPage ?? page, pageCount);
  const rows = pagination === false
    ? dataSource
    : dataSource.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const setCurrentPage = (nextPage: number) => {
    if (paginationConfig?.onChange) {
      paginationConfig.onChange(nextPage, pageSize);
      return;
    }
    setPage(nextPage);
  };
  const range: [number, number] = [
    dataSource.length ? (currentPage - 1) * pageSize + 1 : 0,
    Math.min(currentPage * pageSize, dataSource.length),
  ];

  return (
    <div className={cn('min-w-0 overflow-hidden rounded-[16px] border border-[#f1f2f4] bg-white shadow-[0_2px_20px_rgba(41,37,100,0.06)]', className)} style={style}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-left">
          <thead>
            <tr className="border-b border-[#f1f2f4] bg-white">
              {columns.map((column, index) => (
                <th
                  key={column.key || String(column.dataIndex || index)}
                  className={cn('whitespace-nowrap px-4 text-[12px] font-medium leading-4 tracking-[-0.24px] text-[#8d95a5]', size === 'small' ? 'py-2' : 'py-3')}
                  style={{ width: column.width, textAlign: column.align }}
                >
                  {column.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-10 text-center text-[13px] leading-5 tracking-[-0.26px] text-[#8d95a5]" colSpan={columns.length || 1}>
                  加载中...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td className="px-4 py-10 text-center text-[13px] leading-5 tracking-[-0.26px] text-[#8d95a5]" colSpan={columns.length || 1}>
                  {locale?.emptyText || '暂无数据'}
                </td>
              </tr>
            ) : (
              rows.map((record, index) => {
                const absoluteIndex = pagination === false ? index : (currentPage - 1) * pageSize + index;
                const rowProps = onRow?.(record, absoluteIndex) || {};
                return (
                  <tr
                    key={getRowKey(record, absoluteIndex, rowKey)}
                    {...rowProps}
                    className={cn('border-b border-[#f1f2f4] transition-colors last:border-b-0 hover:bg-[#fafafa]', rowProps.className)}
                  >
                    {columns.map((column, columnIndex) => {
                      const value = getColumnValue(record, column.dataIndex);
                      return (
                        <td
                          key={column.key || String(column.dataIndex || columnIndex)}
                          className={cn('px-4 text-[13px] leading-5 tracking-[-0.26px] text-[#2d3139]', size === 'small' ? 'py-2' : 'py-3', column.ellipsis && 'max-w-72 truncate')}
                          style={{ width: column.width, textAlign: column.align }}
                        >
                          {column.render ? column.render(value, record, absoluteIndex) : value ?? '-'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {pagination !== false && total > pageSize && (
        <div className="flex items-center justify-end gap-2 border-t border-[#f1f2f4] px-4 py-3">
          {paginationConfig?.showTotal && (
            <div className="mr-auto text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">{paginationConfig.showTotal(total, range)}</div>
          )}
          <Button size="small" disabled={currentPage <= 1} onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}>
            上一页
          </Button>
          <span className="rounded-[10px] bg-[#17191d] px-3 py-1 text-[13px] font-medium leading-5 tracking-[-0.26px] text-white">{currentPage}</span>
          <Button size="small" disabled={currentPage >= pageCount} onClick={() => setCurrentPage(Math.min(pageCount, currentPage + 1))}>
            下一页
          </Button>
        </div>
      )}
    </div>
  );
}

type SelectOptionValue = string | number | boolean | undefined;
export type SelectOptionType = {
  label?: any;
  value: SelectOptionValue;
  disabled?: boolean;
  [key: string]: any;
};

export type SelectProps = {
  value?: any;
  defaultValue?: any;
  options?: SelectOptionType[];
  children?: React.ReactNode;
  placeholder?: string;
  onChange?: (value: any, option?: any) => void;
  disabled?: boolean;
  loading?: boolean;
  allowClear?: boolean;
  showSearch?: boolean;
  filterOption?: (input: string, option?: SelectOptionType) => boolean;
  optionFilterProp?: string;
  mode?: 'multiple' | 'tags';
  tokenSeparators?: string[];
  getPopupContainer?: () => HTMLElement;
  notFoundContent?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
};

function SelectOption(_props: SelectOptionType & { children?: React.ReactNode }) {
  return null;
}

function optionLabel(option?: SelectOptionType) {
  if (!option) {
    return '';
  }
  if (typeof option.label === 'string' || typeof option.label === 'number') {
    return String(option.label);
  }
  return String(option.value);
}

function collectOptions(options?: SelectOptionType[], children?: React.ReactNode): SelectOptionType[] {
  const childOptions = Children.toArray(children)
    .filter(isValidElement)
    .map((child: any) => ({
      ...child.props,
      label: child.props.children,
      value: child.props.value,
    }));
  return [...(options || []), ...childOptions];
}

function useOutsideClick<T extends HTMLElement>(onOutside: () => void) {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onOutside();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onOutside]);
  return ref;
}

export function Select({
  value: controlledValue,
  defaultValue,
  options,
  children,
  placeholder = '请选择',
  onChange,
  disabled,
  loading,
  allowClear,
  showSearch,
  filterOption,
  optionFilterProp = 'label',
  mode,
  className,
  style,
}: SelectProps) {
  const isMultiple = mode === 'multiple' || mode === 'tags';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const allOptions = useMemo(() => collectOptions(options, children), [options, children]);
  const [value, setValue] = useOptionalControlled<any>(
    controlledValue,
    defaultValue ?? (isMultiple ? [] : undefined),
    onChange
  );
  const ref = useOutsideClick<HTMLDivElement>(() => setOpen(false));
  const selectedOptions = allOptions.filter((option) =>
    isMultiple ? (Array.isArray(value) ? value.includes(option.value) : false) : Object.is(option.value, value)
  );
  const selectedLabel = isMultiple
    ? selectedOptions.map(optionLabel).join(', ')
    : optionLabel(selectedOptions[0]);
  const filteredOptions = allOptions.filter((option) => {
    if (!query) {
      return true;
    }
    if (filterOption) {
      return filterOption(query, option);
    }
    const source = optionFilterProp === 'value' ? String(option.value) : optionLabel(option);
    return source.toLowerCase().includes(query.toLowerCase());
  });

  const choose = (option: SelectOptionType) => {
    if (option.disabled) {
      return;
    }
    if (isMultiple) {
      const current = Array.isArray(value) ? value : [];
      const nextValue = current.includes(option.value)
        ? current.filter((item) => item !== option.value)
        : [...current, option.value];
      const nextOptions = allOptions.filter((item) => nextValue.includes(item.value));
      setValue(nextValue, nextOptions);
      return;
    }
    setValue(option.value, option);
    setOpen(false);
    setQuery('');
  };

  const addTag = () => {
    const tag = query.trim();
    if (!tag || mode !== 'tags') {
      return;
    }
    const current = Array.isArray(value) ? value : [];
    if (!current.includes(tag)) {
      setValue([...current, tag], [...selectedOptions, { value: tag, label: tag }]);
    }
    setQuery('');
  };

  return (
    <div ref={ref} className={cn('relative min-w-0', className)} style={style}>
      <button
        type="button"
        disabled={disabled}
        className={cn(
          'flex min-h-9 w-full items-center justify-between gap-2 rounded-[12px] border border-[#e2e4e8] bg-white px-3 py-1.5 text-left text-[14px] leading-[22px] tracking-[-0.28px] text-[#2d3139] shadow-none transition-colors hover:border-[#c6cad2] focus:border-[#8d95a5] focus:outline-none focus:ring-[3px] focus:ring-[#5837fb]/10 disabled:cursor-not-allowed disabled:bg-[#f7f8fa] disabled:text-[#8d95a5]',
          isMultiple && 'h-auto'
        )}
        onClick={() => setOpen((current) => !current)}
      >
        <span className={cn('min-w-0 flex-1 truncate', !selectedLabel && 'text-[#8d95a5]')}>
          {selectedLabel || placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8d95a5]" />}
          {allowClear && !isEmpty(value) && (
            <span
              role="button"
              tabIndex={0}
              className="rounded-[8px] p-0.5 text-[#8d95a5] hover:bg-[#f1f2f4] hover:text-[#5a6272]"
              onClick={(event) => {
                event.stopPropagation();
                setValue(isMultiple ? [] : undefined, undefined);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-[#8d95a5]" />
        </span>
      </button>
      {open && (
        <div className="absolute z-[1050] mt-2 max-h-72 w-full min-w-[180px] overflow-hidden rounded-[16px] border border-[#f1f2f4] bg-white p-2 shadow-[0_2px_20px_rgba(41,37,100,0.06)]">
          {(showSearch || mode === 'tags') && (
            <input
              value={query}
              autoFocus
              placeholder={mode === 'tags' ? '输入后回车添加' : '搜索'}
              className="mb-1 h-8 w-full rounded-[10px] border border-[#e2e4e8] px-2 text-[13px] leading-5 tracking-[-0.26px] outline-none placeholder:text-[#8d95a5] focus:border-[#8d95a5] focus:ring-[3px] focus:ring-[#5837fb]/10"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  addTag();
                }
              }}
            />
          )}
          <div className="max-h-60 overflow-auto">
            {filteredOptions.map((option) => {
              const active = isMultiple
                ? Array.isArray(value) && value.includes(option.value)
                : Object.is(option.value, value);
              return (
                <button
                  type="button"
                  key={String(option.value)}
                  disabled={option.disabled}
                  className={cn(
                    'flex min-h-8 w-full items-center justify-between rounded-[10px] px-2 py-1.5 text-left text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272] hover:bg-[#f1f2f4] disabled:cursor-not-allowed disabled:text-[#c6cad2]',
                    active && 'bg-[#f7f5ff] text-[#5837fb]'
                  )}
                  onClick={() => choose(option)}
                >
                  <span className="truncate">{option.label ?? String(option.value)}</span>
                  {active && <Check className="h-3.5 w-3.5" />}
                </button>
              );
            })}
            {mode === 'tags' && query.trim() && !allOptions.some((option) => option.value === query.trim()) && (
              <button
                type="button"
                className="flex min-h-8 w-full items-center rounded-[10px] px-2 py-1.5 text-left text-[13px] leading-5 tracking-[-0.26px] text-[#2d3139] hover:bg-[#f1f2f4]"
                onClick={addTag}
              >
                添加 "{query.trim()}"
              </button>
            )}
            {!filteredOptions.length && mode !== 'tags' && (
            <div className="px-2 py-6 text-center text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">暂无选项</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
Select.Option = SelectOption;

type SwitchProps = {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  size?: 'small' | 'default' | string;
  loading?: boolean;
};

export function Switch({ checked, defaultChecked = false, onChange, disabled, className, size, loading }: SwitchProps) {
  const [value, setValue] = useOptionalControlled<boolean>(checked, defaultChecked, onChange);
  const small = size === 'small';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      disabled={disabled || loading}
      className={cn(
        'relative inline-flex items-center rounded-full transition-colors',
        small ? 'h-5 w-9' : 'h-6 w-11',
        value ? 'bg-[#5837fb]' : 'bg-[#d4d7dd]',
        (disabled || loading) && 'cursor-not-allowed opacity-60',
        className
      )}
      onClick={() => setValue(!value)}
    >
      <span
        className={cn(
          'inline-block rounded-full bg-white shadow-[0_2px_8px_rgba(41,37,100,0.10)] transition-transform',
          small ? 'h-4 w-4' : 'h-5 w-5',
          value ? (small ? 'translate-x-4' : 'translate-x-5') : 'translate-x-0.5'
        )}
      />
    </button>
  );
}

type RadioValue = any;

type RadioProps = {
  value?: RadioValue;
  checked?: boolean;
  children?: React.ReactNode;
  onChange?: (event: { target: { value: RadioValue; checked: boolean } }) => void;
  disabled?: boolean;
};

function RadioItem({ value, checked, children, onChange, disabled }: RadioProps) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272]', disabled && 'cursor-not-allowed opacity-60')}>
      <input
        type="radio"
        className="h-4 w-4 accent-[#5837fb]"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange?.({ target: { value: value as RadioValue, checked: event.target.checked } })}
      />
      <span>{children}</span>
    </label>
  );
}

type RadioGroupProps = {
  value?: RadioValue;
  defaultValue?: RadioValue;
  options?: Array<{ label: React.ReactNode; value: RadioValue; disabled?: boolean }>;
  children?: React.ReactNode;
  onChange?: (event: { target: { value: RadioValue } }) => void;
  optionType?: 'default' | 'button';
  buttonStyle?: 'outline' | 'solid';
  disabled?: boolean;
  className?: string;
};

function RadioGroup({ value: controlledValue, defaultValue, options, children, onChange, optionType, disabled, className }: RadioGroupProps) {
  const [value, setValue] = useOptionalControlled<RadioValue | undefined>(
    controlledValue,
    defaultValue,
    (nextValue) => onChange?.({ target: { value: nextValue as RadioValue } })
  );
  const renderedOptions = options || Children.toArray(children).filter(isValidElement).map((child: any) => ({
    label: child.props.children,
    value: child.props.value,
    disabled: child.props.disabled,
  }));

  return (
    <div className={cn('flex flex-wrap gap-2', optionType === 'button' && 'gap-0', className)}>
      {renderedOptions.map((option) => {
        const active = Object.is(value, option.value);
        if (optionType === 'button') {
          return (
            <button
              type="button"
              key={String(option.value)}
              disabled={disabled || option.disabled}
              className={cn(
                'h-8 border border-[#e2e4e8] bg-white px-3 text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#5a6272] first:rounded-l-[12px] last:rounded-r-[12px] hover:bg-[#f7f8fa]',
                active && 'border-[#5837fb] bg-[#5837fb] text-white hover:bg-[#5837fb]'
              )}
              onClick={() => setValue(option.value)}
            >
              {option.label}
            </button>
          );
        }
        return (
          <RadioItem
            key={String(option.value)}
            value={option.value}
            checked={active}
            disabled={disabled || option.disabled}
            onChange={() => setValue(option.value)}
          >
            {option.label}
          </RadioItem>
        );
      })}
    </div>
  );
}

export const Radio = RadioItem as typeof RadioItem & { Group: typeof RadioGroup };
Radio.Group = RadioGroup;

type DatePickerProps = {
  value?: Dayjs | null;
  defaultValue?: Dayjs | null;
  onChange?: (value: Dayjs | null, dateString?: string) => void;
  showTime?: boolean;
  placeholder?: string;
  disabled?: boolean;
  style?: React.CSSProperties;
  className?: string;
  format?: string;
};

function formatDateInput(value?: Dayjs | null, showTime?: boolean) {
  if (!value) {
    return '';
  }
  return value.format(showTime ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD');
}

function parseDateInput(value: string, showTime?: boolean) {
  if (!value) {
    return null;
  }
  return dayjs(value, showTime ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD');
}

function DatePickerBase({ value, defaultValue = null, onChange, showTime, placeholder, disabled, style, className }: DatePickerProps) {
  const [innerValue, setInnerValue] = useOptionalControlled<Dayjs | null>(value === undefined ? undefined : value, defaultValue, onChange);
  return (
    <input
      type={showTime ? 'datetime-local' : 'date'}
      value={formatDateInput(innerValue, showTime)}
      disabled={disabled}
      placeholder={placeholder}
      style={style}
      className={cn(inputClassName, className)}
      onChange={(event) => {
        const nextValue = parseDateInput(event.target.value, showTime);
        setInnerValue(nextValue, event.target.value);
      }}
    />
  );
}

type RangePickerProps = {
  value?: [Dayjs | null, Dayjs | null] | null;
  onChange?: (value: [Dayjs | null, Dayjs | null] | null, dateStrings?: [string, string]) => void;
  showTime?: boolean;
  format?: string;
  presets?: Array<{ label: React.ReactNode; value: [Dayjs, Dayjs] }>;
  className?: string;
  style?: React.CSSProperties;
};

function RangePicker({ value, onChange, showTime, className, style }: RangePickerProps) {
  const [innerValue, setInnerValue] = useOptionalControlled<[Dayjs | null, Dayjs | null] | null>(
    value === undefined ? undefined : value,
    null,
    onChange
  );
  const start = innerValue?.[0] || null;
  const end = innerValue?.[1] || null;
  const update = (next: [Dayjs | null, Dayjs | null]) => {
    setInnerValue(next, [formatDateInput(next[0], showTime), formatDateInput(next[1], showTime)]);
  };
  return (
    <div className={cn('flex items-center gap-2', className)} style={style}>
      <input
        type={showTime ? 'datetime-local' : 'date'}
        value={formatDateInput(start, showTime)}
        className={inputClassName}
        onChange={(event) => update([parseDateInput(event.target.value, showTime), end])}
      />
      <span className="text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]">至</span>
      <input
        type={showTime ? 'datetime-local' : 'date'}
        value={formatDateInput(end, showTime)}
        className={inputClassName}
        onChange={(event) => update([start, parseDateInput(event.target.value, showTime)])}
      />
    </div>
  );
}

export const DatePicker = DatePickerBase as typeof DatePickerBase & { RangePicker: typeof RangePicker };
DatePicker.RangePicker = RangePicker;

type ModalProps = {
  open?: boolean;
  title?: React.ReactNode;
  children?: React.ReactNode;
  onCancel?: () => void;
  onOk?: () => void | Promise<void>;
  okText?: React.ReactNode;
  cancelText?: React.ReactNode;
  confirmLoading?: boolean;
  width?: number | string;
  footer?: React.ReactNode | null;
  destroyOnClose?: boolean;
  destroyOnHidden?: boolean;
  maskClosable?: boolean;
  closable?: boolean;
  centered?: boolean;
  className?: string;
  styles?: {
    body?: React.CSSProperties;
    wrapper?: React.CSSProperties;
  };
  okButtonProps?: { danger?: boolean; disabled?: boolean };
  cancelButtonProps?: { disabled?: boolean };
};

function Portal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) {
    return null;
  }
  return createPortal(children, document.body);
}

function ModalBase({
  open,
  title,
  children,
  onCancel,
  onOk,
  okText = '确定',
  cancelText = '取消',
  confirmLoading,
  width = 520,
  footer,
  destroyOnClose,
  destroyOnHidden,
  maskClosable = true,
  closable = true,
  className,
  styles,
  okButtonProps,
  cancelButtonProps,
}: ModalProps) {
  if (!open && (destroyOnClose || destroyOnHidden)) {
    return null;
  }
  if (!open) {
    return null;
  }
  return (
    <Portal>
      <div className="fixed inset-0 z-[1000] flex items-center justify-center px-4 py-8">
        <div
          className="absolute inset-0 bg-[#0b0c0e]/30 backdrop-blur-[2px]"
          onClick={() => maskClosable && onCancel?.()}
        />
        <section
          className={cn('relative max-h-[86vh] overflow-hidden rounded-[20px] border border-[#f1f2f4] bg-white text-[#2d3139] shadow-[0_20px_60px_rgba(41,37,100,0.12)]', className)}
          style={{ width, maxWidth: 'calc(100vw - 32px)' }}
        >
          <div className="flex items-center justify-between border-b border-[#f1f2f4] px-6 py-5">
            <h2 className="m-0 text-[16px] font-medium leading-6 tracking-[-0.32px] text-[#000000]">{title}</h2>
            {closable && (
              <button
                type="button"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[12px] text-[#8d95a5] hover:bg-[#f1f2f4] hover:text-[#5a6272]"
                onClick={onCancel}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="max-h-[calc(86vh-132px)] overflow-auto px-6 py-5" style={styles?.body}>{children}</div>
          {footer !== null && (
            <div className="flex justify-end gap-2 border-t border-[#f1f2f4] bg-white px-6 py-5">
              {footer !== undefined ? (
                footer
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cancelButtonProps?.disabled}
                    className="h-9 rounded-[12px] border border-[#e2e4e8] bg-white px-4 text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#2d3139] shadow-none hover:bg-[#f7f8fa]"
                    onClick={onCancel}
                  >
                    {cancelText}
                  </button>
                  <button
                    type="button"
                    disabled={confirmLoading || okButtonProps?.disabled}
                    className={cn(
                      'inline-flex h-9 items-center gap-2 rounded-[12px] px-4 text-[13px] font-medium leading-5 tracking-[-0.26px] text-white disabled:cursor-not-allowed disabled:opacity-60',
                      okButtonProps?.danger ? 'bg-[#ed1912] hover:bg-[#be140e]' : 'bg-[#17191d] hover:bg-[#2d3139]'
                    )}
                    onClick={onOk}
                  >
                    {confirmLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {okText}
                  </button>
                </>
              )}
            </div>
          )}
        </section>
      </div>
    </Portal>
  );
}

type ConfirmConfig = {
  title?: React.ReactNode;
  content?: React.ReactNode;
  onOk?: () => void | Promise<void>;
  onCancel?: () => void;
  okText?: React.ReactNode;
  cancelText?: React.ReactNode;
  okType?: string;
  width?: number | string;
  okButtonProps?: { danger?: boolean; disabled?: boolean };
};

function confirm(config: ConfirmConfig) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | null = createRoot(container);

  const destroy = () => {
    root?.unmount();
    root = null;
    container.remove();
  };

  function ConfirmDialog() {
    const [loading, setLoading] = useState(false);
    return (
      <ModalBase
        open
        title={config.title}
        width={config.width}
        onCancel={() => {
          config.onCancel?.();
          destroy();
        }}
        footer={
          <>
            {config.cancelText !== null && (
              <button
                type="button"
                className="h-9 rounded-[12px] border border-[#e2e4e8] bg-white px-4 text-[13px] font-medium leading-5 tracking-[-0.26px] text-[#2d3139] shadow-none hover:bg-[#f7f8fa]"
                onClick={() => {
                  config.onCancel?.();
                  destroy();
                }}
              >
                {config.cancelText || '取消'}
              </button>
            )}
            <button
              type="button"
              disabled={loading || config.okButtonProps?.disabled}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-[12px] px-4 text-[13px] font-medium leading-5 tracking-[-0.26px] text-white disabled:cursor-not-allowed disabled:opacity-60',
                config.okButtonProps?.danger || config.okType === 'danger' ? 'bg-[#ed1912] hover:bg-[#be140e]' : 'bg-[#17191d] hover:bg-[#2d3139]'
              )}
              onClick={async () => {
                setLoading(true);
                try {
                  await config.onOk?.();
                  destroy();
                } finally {
                  setLoading(false);
                }
              }}
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {config.okText || '确定'}
            </button>
          </>
        }
      >
        <div className="text-[13px] leading-5 tracking-[-0.26px] text-[#5a6272]">{config.content}</div>
      </ModalBase>
    );
  }

  root.render(<ConfirmDialog />);
  return { destroy };
}

function info(config: ConfirmConfig) {
  return confirm({ ...config, cancelText: null, okText: config.okText || '知道了' });
}

export const Modal = ModalBase as typeof ModalBase & { confirm: typeof confirm; info: typeof info };
Modal.confirm = confirm;
Modal.info = info;

type DrawerProps = {
  open?: boolean;
  title?: React.ReactNode;
  children?: React.ReactNode;
  onClose?: () => void;
  width?: number | string;
  placement?: 'right' | 'left';
  footer?: React.ReactNode;
  destroyOnClose?: boolean;
  destroyOnHidden?: boolean;
  className?: string;
  loading?: boolean;
  getContainer?: boolean | HTMLElement | (() => HTMLElement);
  styles?: {
    wrapper?: React.CSSProperties;
    body?: React.CSSProperties;
  };
};

export function Drawer({
  open,
  title,
  children,
  onClose,
  width = 520,
  placement = 'right',
  footer,
  destroyOnClose,
  destroyOnHidden,
  className,
  loading,
  styles,
}: DrawerProps) {
  if (!open && (destroyOnClose || destroyOnHidden)) {
    return null;
  }
  if (!open) {
    return null;
  }
  return (
    <Portal>
      <div className="fixed inset-0 z-[1000]">
        <div className="absolute inset-0 bg-[#0b0c0e]/25 backdrop-blur-[1px]" onClick={onClose} />
        <aside
          className={cn(
            'absolute top-0 flex h-full flex-col border-[#f1f2f4] bg-white text-[#2d3139] shadow-[0_20px_60px_rgba(41,37,100,0.12)]',
            placement === 'left' ? 'left-0 border-r' : 'right-0 border-l',
            className
          )}
          style={{ width: styles?.wrapper?.width || width, maxWidth: 'calc(100vw - 24px)', ...styles?.wrapper }}
        >
          <div className="flex items-center justify-between border-b border-[#f1f2f4] px-6 py-5">
            <h2 className="m-0 text-[16px] font-medium leading-6 tracking-[-0.32px] text-[#000000]">{title}</h2>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[12px] text-[#8d95a5] hover:bg-[#f1f2f4] hover:text-[#5a6272]"
              onClick={onClose}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-[#fafafa] px-6 py-5" style={styles?.body}>
            {loading ? <div className="py-10 text-center text-[13px] leading-5 tracking-[-0.26px] text-[#8d95a5]">加载中...</div> : children}
          </div>
          {footer && <div className="border-t border-[#f1f2f4] bg-white px-6 py-5">{footer}</div>}
        </aside>
      </div>
    </Portal>
  );
}
