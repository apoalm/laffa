import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Switch } from '@laffa/ui/components/switch'
import { cn } from '@laffa/ui/lib/utils'
import { Bell, BellOff, BellRing, CircleAlert, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PushHelpSheet } from './help-sheet'
import { PROBLEMS, usePush } from './use-push'

/** What the state of this device means for its owner. `offText` is for somebody whom it concerns in another way. */
export function usePushText(offText?: string): string {
  const { t } = useTranslation()
  const { state, isComputer } = usePush()
  if (state === 'loading' || state === 'saving') return t('common.loading')
  if (state === 'asking') return t('push.asking')
  if (state === 'on') return t(isComputer ? 'push.state.onWide' : 'push.state.on')
  return state === 'off' && offText ? offText : t(`push.state.${state}`)
}

type PushDeviceCardProps = {
  /** What they hear about, as the rest of a sentence. */
  gets: string
  offText?: string
  /** On a computer, whether to offer the phone too. */
  hasPhoneHint?: boolean
  className?: string
}

/** Turns the notifications of this device on and off. */
export function PushDeviceCard({ gets, offText, hasPhoneHint = true, className }: PushDeviceCardProps) {
  const { t } = useTranslation()
  const { state, problem, isComputer, turnOn, turnOff } = usePush()
  const text = usePushText(offText)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const isOn = state === 'on'
  const isChanging = state === 'loading' || state === 'asking' || state === 'saving'
  const hasSwitch = isOn || state === 'off' || isChanging
  const Icon = isOn ? BellRing : hasSwitch ? Bell : BellOff
  const help = state === 'blocked' ? 'unblock' : state === 'homeScreen' ? 'homeScreen' : undefined
  return (
    <Card className={cn('shrink-0', className)}>
      <div className="flex items-center gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', isOn ? 'bg-teal-50 text-teal-700' : 'bg-navy-50 text-navy-600')}>
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{t('push.device')}</p>
          <p role="status" className="text-hint text-muted-foreground">{text}</p>
        </div>
        {hasSwitch && (
          <Switch checked={isOn || state === 'asking' || state === 'saving'} pending={isChanging} onCheckedChange={(next) => void (next ? turnOn() : turnOff())} label={t('push.device')} />
        )}
      </div>
      {problem && (
        <p role="alert" className="mt-3 flex items-start gap-1 text-hint font-semibold text-danger">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t(PROBLEMS[problem])}
        </p>
      )}
      {help && (
        <Button type="button" variant="secondary" block onClick={() => setIsHelpOpen(true)} className="mt-3">
          {t(help === 'unblock' ? 'push.unblock' : 'push.how')}
        </Button>
      )}
      {isOn && (
        <p className="mt-3 border-t border-sand-200 pt-3 text-hint text-muted-foreground">
          <span className="font-semibold text-foreground">{t('push.youGet')}</span> {gets}
        </p>
      )}
      {isOn && isComputer && hasPhoneHint && (
        <p className="mt-2 flex items-start gap-2 text-hint text-muted-foreground">
          <Smartphone aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t('push.quit')}
        </p>
      )}
      {/* It stays while it opens the next step, although the state may change behind it. */}
      <PushHelpSheet kind={help ?? 'unblock'} open={isHelpOpen} onOpenChange={setIsHelpOpen} />
    </Card>
  )
}
