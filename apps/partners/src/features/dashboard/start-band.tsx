import { Card } from '@laffa/ui/components/card'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Asks for the one press that everything else waits for. A card on a phone, a band on a wide screen. */
export function StartBand({ icon: Icon, title, hint, action }: { icon: LucideIcon; title: string; hint: string; action: ReactNode }) {
  return (
    <Card className="flex shrink-0 flex-col items-center gap-3 text-center lg:max-w-6xl lg:flex-row lg:bg-navy-800 lg:text-start lg:text-white">
      <span className="flex size-14 shrink-0 -rotate-4 items-center justify-center rounded-t-tile rounded-b-xl bg-orange-50 text-orange-600 lg:size-11 lg:rounded-t-2xl lg:rounded-b-lg">
        <Icon aria-hidden className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-title font-extrabold">{title}</p>
        <p className="text-small text-muted-foreground lg:text-white">{hint}</p>
      </div>
      {action}
    </Card>
  )
}
