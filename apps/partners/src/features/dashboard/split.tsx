import { cn } from '@laffa/ui/lib/utils'
import type { ReactNode } from 'react'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { DashboardPage } from './page'

type SplitProps = {
  title: string
  /** The button that adds to the list. */
  action?: ReactNode
  /** The same as a small button in the header of a phone, if the list is long. */
  headerAction?: ReactNode
  /** What stands above both parts, such as tabs. */
  toolbar?: ReactNode
  /** Back to the page it belongs to, on a phone. */
  onBack?(): void
  list: ReactNode
  /** What is open in the list, usually an Outlet with a Detail in it. Null if nothing is. */
  detail: ReactNode
  /** The list takes the whole width, because nothing in it opens. */
  isListWide?: boolean
  /** The detail has two columns of its own, and the list leaves it the room. */
  hasWideDetail?: boolean
  /** In the place of the detail while nothing is open. */
  empty?: string
}

/** A list with what is open in it beside it. A phone shows one of the two. */
export function Split({ title, action, headerAction, onBack, toolbar, list, isListWide, hasWideDetail, detail, empty }: SplitProps) {
  const isWide = useIsWide()
  const isAlone = !isWide && Boolean(detail)
  return (
    <DashboardPage title={title} action={action} headerAction={headerAction} onBack={onBack} bare={isAlone}>
      {!isAlone && toolbar}
      <div
        key="parts"
        className={cn(
          'contents',
          isWide && 'grid min-h-0 max-w-6xl flex-1 gap-5',
          isWide && !isListWide && 'grid-cols-[18rem_minmax(0,1fr)]',
          isWide && !isListWide && (hasWideDetail ? '2xl:grid-cols-[22.5rem_minmax(0,1fr)]' : 'xl:grid-cols-[22.5rem_minmax(0,1fr)]'),
        )}
      >
        {/* The margin leaves room for the shadows and the focus rings. */}
        {!isAlone && <div className={cn('contents', isWide && 'relative -m-1 block min-h-0 overflow-y-auto p-1')}>{list}</div>}
        {detail || (isWide && !isListWide && empty && <p className="py-8 text-center text-muted-foreground">{empty}</p>)}
      </div>
    </DashboardPage>
  )
}
