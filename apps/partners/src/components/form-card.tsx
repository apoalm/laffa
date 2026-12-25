import { Card } from '@laffa/ui/components/card'
import type { ReactNode } from 'react'

/** A white card with a title, for one part of a form. */
export function FormCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card>
      <h2 className="text-title font-extrabold">{title}</h2>
      {hint && <p className="text-hint text-muted-foreground">{hint}</p>}
      <div className="mt-3 flex flex-col gap-4">{children}</div>
    </Card>
  )
}
