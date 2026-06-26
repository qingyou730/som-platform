import { Toaster as SonnerToaster } from 'sonner';

export function Toaster() {
  return (
    <SonnerToaster
      richColors
      closeButton
      position="top-right"
      toastOptions={{
        classNames: {
          toast:
            'rounded-[16px] border border-[#f1f2f4] bg-white text-[#2d3139] shadow-[0_20px_60px_rgba(41,37,100,0.12)]',
          title: 'text-[13px] font-medium leading-5 tracking-[-0.26px]',
          description: 'text-[12px] leading-4 tracking-[-0.24px] text-[#8d95a5]',
          actionButton: 'rounded-[12px] bg-[#17191d] text-white',
          cancelButton: 'rounded-[12px] bg-[#f1f2f4] text-[#5a6272]',
        },
      }}
    />
  );
}
