import { toast } from 'sonner';

type ToastMessage = string | number | boolean | null | undefined;

function text(message: ToastMessage) {
  return message == null ? '' : String(message);
}

export const notify = {
  success(message: ToastMessage, _duration?: number) {
    toast.success(text(message));
  },
  error(message: ToastMessage, _duration?: number) {
    toast.error(text(message));
  },
  warning(message: ToastMessage, _duration?: number) {
    toast.warning(text(message));
  },
  info(message: ToastMessage, _duration?: number) {
    toast.info(text(message));
  },
  useMessage() {
    return [notify, null] as const;
  },
};
