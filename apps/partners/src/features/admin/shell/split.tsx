import type { ReactNode } from 'react'

import { useIsWide } from '../../../lib/use-is-wide'
import { AdminPage } from './admin-page'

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
  /** In the place of the detail while nothing is open. */
  empty?: string
}

/** A list with what is open in it beside it. A phone shows one of the two. */
export function Split({ title, action, headerAction, onBack, toolbar, list, detail, empty }: SplitProps) {
  const isWide = useIsWide()
  if (!isWide && detail) return detail
  if (!isWide) {
    return (
      <AdminPage title={title} action={action} headerAction={headerAction} onBack={onBack}>
        {toolbar}
        {list}
      </AdminPage>
    )
  }
  return (
    <AdminPage title={title} action={action}>
      {toolbar}
      <div className="grid min-h-0 max-w-6xl flex-1 grid-cols-[18rem_minmax(0,1fr)] gap-5 xl:grid-cols-[22.5rem_minmax(0,1fr)]">
        {/* The margin leaves room for the shadows and the focus rings. */}
        <div className="relative -m-1 min-h-0 overflow-y-auto p-1">{list}</div>
        {detail ?? (empty && <p className="py-8 text-center text-muted-foreground">{empty}</p>)}
      </div>
    </AdminPage>
  )
}
