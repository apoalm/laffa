import { cn } from '@laffa/ui/lib/utils'
import type { ReactNode } from 'react'

/** The button of a page. It stays at the bottom of a phone, and stands after the content of a wide screen. Its parent is a column. */
export function BottomBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-20 -mx-4 mt-auto -mb-4 flex flex-col gap-2 border-t bg-card px-4 py-3 lg:static lg:m-0 lg:border-0 lg:bg-transparent lg:p-0',
        className,
      )}
    >
      {children}
    </div>
  )
}
