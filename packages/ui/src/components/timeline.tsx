import { Check, type LucideIcon, X } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/utils'

export type TimelineStep = {
  key: string
  /** Until the step is done, or where it was over. */
  icon: LucideIcon
  title: string
  detail?: ReactNode
  /** Over: it ended here, and nothing went wrong. */
  state: 'done' | 'now' | 'todo' | 'fail' | 'over'
}

const dots = {
  done: 'bg-teal-500 text-white',
  now: 'bg-primary text-white ring-5 ring-orange-100',
  todo: 'bg-sand-200 text-sand-600',
  fail: 'bg-danger text-white',
  over: 'bg-sand-600 text-white',
}

/** How far something came. What it is at now, or how it ended, is the current step. */
export function Timeline({ label, steps }: { label: string; steps: readonly TimelineStep[] }) {
  return (
    <ol aria-label={label} className="flex flex-col">
      {steps.map(({ key, icon, title, detail, state }, index) => {
        const Icon = state === 'done' ? Check : state === 'fail' ? X : icon
        const isLast = index === steps.length - 1
        return (
          <li key={key} aria-current={state === 'done' || state === 'todo' ? undefined : 'step'} className={cn('relative flex gap-3', !isLast && 'pb-5')}>
            {!isLast && <span aria-hidden className={cn('absolute start-3.25 top-7 bottom-0 w-0.5', state === 'done' ? 'bg-teal-500' : 'bg-sand-300')} />}
            <span className={cn('relative flex size-7 shrink-0 items-center justify-center rounded-full', dots[state])}>
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className={cn('text-option wrap-anywhere', state === 'todo' ? 'font-semibold text-muted-foreground' : 'font-extrabold')}>{title}</p>
              {detail && <p className="text-hint text-muted-foreground wrap-anywhere">{detail}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
