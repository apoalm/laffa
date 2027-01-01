import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { toast } from '@laffa/ui/components/toaster'
import { cn } from '@laffa/ui/lib/utils'
import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { keepFocus } from './focus'
import { PushHelpSheet } from './help-sheet'
import { PROBLEMS, usePush } from './use-push'

/** Turns it on, and says how it went. For a button that goes away with the answer. `hasAccount` is false for somebody without an account page to fix it in. */
export function useTurnOn({ hasAccount = true } = {}) {
  const { t } = useTranslation()
  const { turnOn } = usePush()
  return async () => {
    const outcome = await turnOn()
    if (outcome === 'on') toast.success(t('push.isOn'))
    else if (outcome === 'blocked' && hasAccount) toast.error(t('push.refused'))
    else if (outcome === 'failed' || outcome === 'invalid') toast.error(t(PROBLEMS[outcome]))
    keepFocus()
  }
}

/**
 * Asks in our own words before the browser does: somebody who refuses the browser is never asked again. It is
 * smaller than what the page is for.
 */
export function PushAskCard({ title, hint, isNarrow }: { title: string; hint: string; /** A column has no room for the buttons beside the text. */ isNarrow?: boolean }) {
  const { t } = useTranslation()
  const { state, mayAsk, later } = usePush()
  const turnOn = useTurnOn()
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  if (!mayAsk) return null
  const needsHome = state === 'homeScreen'
  return (
    <Card role="group" aria-label={title} className={cn('flex shrink-0 flex-col gap-3', !isNarrow && 'lg:max-w-6xl lg:flex-row lg:items-center')}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600">
          <Bell aria-hidden className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="font-extrabold">{title}</p>
          <p className="text-hint text-muted-foreground">{needsHome ? t('push.state.homeScreen') : hint}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          loading={state === 'asking' || state === 'saving'}
          onClick={() => (needsHome ? setIsHelpOpen(true) : void turnOn())}
          className={cn('min-h-12 px-5 py-2', isNarrow ? 'flex-1' : 'max-lg:flex-1')}
        >
          {t(needsHome ? 'push.how' : 'push.on')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            later()
            toast.success(t('push.laterHint'))
            keepFocus()
          }}
          className="min-h-12 px-4 py-2"
        >
          {t('push.later')}
        </Button>
      </div>
      <PushHelpSheet kind="homeScreen" open={isHelpOpen} onOpenChange={setIsHelpOpen} />
    </Card>
  )
}
