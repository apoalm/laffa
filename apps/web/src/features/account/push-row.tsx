import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { usePushText } from '@laffa/web-core/push/device-card'
import { PushHelpSheet } from '@laffa/web-core/push/help-sheet'
import { PROBLEMS, usePush } from '@laffa/web-core/push/use-push'
import { Bell, BellOff, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsRow } from '@laffa/web-core/components/settings-row'

/** The notifications of this device, among the settings of the account. */
export function PushRow() {
  const { t } = useTranslation()
  const { state, turnOn, turnOff } = usePush()
  const text = usePushText()
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const label = t('common.notifications')
  const help = state === 'blocked' ? 'unblock' : state === 'homeScreen' ? 'homeScreen' : undefined
  if (state === 'oldIphone' || state === 'unsupported') return <SettingsRow icon={BellOff} label={label} hint={text} />
  const isChanging = state === 'loading' || state === 'asking' || state === 'saving'
  const change = async (next: boolean) => {
    if (!next) return turnOff()
    const outcome = await turnOn()
    if (outcome === 'failed' || outcome === 'invalid') toast.error(t(PROBLEMS[outcome]))
  }
  return (
    <>
      {help ? (
        <button
          type="button"
          onClick={() => setIsHelpOpen(true)}
          className="w-full cursor-pointer rounded-xl text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <SettingsRow icon={help === 'unblock' ? BellOff : Bell} label={label} hint={t(help === 'unblock' ? 'push.row.blocked' : 'push.row.homeScreen')}>
            <span className="text-small text-muted-foreground">{t(help === 'unblock' ? 'push.row.allow' : 'push.how')}</span>
            <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
          </SettingsRow>
        </button>
      ) : (
        <SettingsRow icon={Bell} label={label} hint={<span role="status">{state === 'asking' ? text : t('push.row.here')}</span>}>
          <Switch checked={state === 'on' || state === 'asking' || state === 'saving'} pending={isChanging} onCheckedChange={(next) => void change(next)} label={t('push.device')} />
        </SettingsRow>
      )}
      {/* Beside the row: the steps stay open while the state behind them changes. */}
      <PushHelpSheet kind={help ?? 'unblock'} open={isHelpOpen} onOpenChange={setIsHelpOpen} />
    </>
  )
}
