import type { Direction } from '@laffa/shared'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

export { toast } from 'sonner'

/** Pass offset and mobileOffset to keep toasts above a floating cart bar. */
export function Toaster({ dir, ...props }: Omit<ToasterProps, 'dir'> & { dir: Direction }) {
  return (
    <Sonner
      dir={dir}
      position="bottom-center"
      icons={{
        success: <CircleCheck aria-hidden className="size-5 text-teal-300" />,
        error: <CircleAlert aria-hidden className="size-5 text-red-300" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: 'flex min-h-14 w-full items-center gap-3 rounded-2xl bg-navy-800 px-4 font-sans text-white shadow-md has-[button]:pe-2',
          title: 'text-option font-semibold',
          description: 'text-hint',
          actionButton:
            'ms-auto h-11 shrink-0 cursor-pointer rounded-full bg-white/14 px-4 text-option font-extrabold',
        },
      }}
      {...props}
    />
  )
}
