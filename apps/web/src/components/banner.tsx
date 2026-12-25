import type { ReactNode } from 'react'

/** Something to know about the whole page, such as a store that is closed. */
export function Banner({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div role="note" className="flex gap-3 rounded-xl bg-navy-800 px-4 py-3 text-small text-white [&>svg]:mt-0.5 [&>svg]:size-5 [&>svg]:shrink-0">
      {icon}
      <div className="min-w-0">
        <h2 className="text-small font-extrabold">{title}</h2>
        {children}
      </div>
    </div>
  )
}
