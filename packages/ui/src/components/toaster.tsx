import type { Direction } from '@laffa/shared'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { cn } from '../lib/utils'

export { toast } from 'sonner'

const defaultIcons = {
  success: <CircleCheck aria-hidden className="size-5 text-teal-300" />,
  error: <CircleAlert aria-hidden className="size-5 text-red-300" />,
}

const defaultClassNames = {
  toast:
    'flex min-h-14 w-full items-center gap-3 rounded-2xl bg-navy-800 px-4 font-sans text-white shadow-md has-[button]:pe-2',
  title: 'text-option font-semibold',
  description: 'text-hint',
  actionButton: 'ms-auto h-11 shrink-0 cursor-pointer rounded-full bg-white/14 px-4 text-option font-extrabold',
}

type ClassNames = NonNullable<NonNullable<ToasterProps['toastOptions']>['classNames']>

/** The caller's classes are added to the defaults, key by key. */
function mergeClassNames(extra: ClassNames = {}): ClassNames {
  const merged: ClassNames = { ...defaultClassNames, ...extra }
  for (const key of Object.keys(defaultClassNames) as (keyof typeof defaultClassNames)[]) {
    merged[key] = cn(defaultClassNames[key], extra[key])
  }
  return merged
}

type Props = Omit<ToasterProps, 'dir' | 'containerAriaLabel'> & {
  dir: Direction
  /** Name of the notifications region, from the caller's translations. */
  containerAriaLabel: string
}

/** Pass offset and mobileOffset to keep toasts above a floating cart bar. */
export function Toaster({ dir, icons, toastOptions, ...props }: Props) {
  return (
    <Sonner
      dir={dir}
      position="bottom-center"
      icons={{ ...defaultIcons, ...icons }}
      toastOptions={{
        unstyled: true,
        ...toastOptions,
        classNames: mergeClassNames(toastOptions?.classNames),
      }}
      {...props}
    />
  )
}
