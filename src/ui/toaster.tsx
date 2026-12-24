import { Toaster as Base } from 'sonner'

export const Toaster = () => (
  <Base
    theme="dark"
    position="bottom-right"
    offset={16}
    mobileOffset={12}
    gap={8}
    toastOptions={{
      classNames: {
        toast: '!rounded-lg !border-line-strong !bg-raised !font-sans !text-sm !text-fg !shadow-popup !gap-3',
        description: '!text-dim',
        actionButton: '!h-7 touch:h-10! !rounded-md !bg-fg !px-2.5 !text-xs !font-medium !text-black',
        cancelButton: '!h-7 touch:h-10! !rounded-md !bg-active !px-2.5 !text-xs !font-medium !text-fg',
        error: '!text-red',
      },
    }}
  />
)
