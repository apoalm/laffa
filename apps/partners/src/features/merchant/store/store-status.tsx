import { MY_STORE_KEY, setStorePaused } from '@laffa/api'
import { formatTime, type Locale, storeStatus, type StoreStatus } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Switch } from '@laffa/ui/components/switch'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import type { TFunction } from 'i18next'
import { Clock, Moon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useNow } from '../../../lib/use-now'
import { useChange } from '../../dashboard/use-change'
import { useMyStore } from '../shell/my-store'

/** When it opens or closes next. */
export function statusLine(t: TFunction, locale: Locale, status: StoreStatus): string {
  if (status.state === 'paused') return t('merchant.store.paused')
  if (status.state === 'open') {
    return status.closesAt ? t('merchant.store.closesAt', { time: formatTime(status.closesAt, locale) }) : t('merchant.store.always')
  }
  if (!status.opens) return t('merchant.store.noHours')
  return t('merchant.store.opensAt', { day: t(`days.${status.opens.weekday}`), time: formatTime(status.opens.at, locale) })
}

/** What customers see now, with the switch that closes the store whatever its hours say. */
export function StatusCard() {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const store = useMyStore()
  const status = storeStatus(store.hours, store.isPaused, useNow())
  const pause = useChange(MY_STORE_KEY, (isPaused: boolean) => setStorePaused(client, store.id, isPaused))
  const isOpen = status.state === 'open'
  const Icon = status.state === 'paused' ? Moon : Clock
  return (
    <Card className="flex items-center gap-3">
      {isOpen ? (
        <span aria-hidden className="mx-1.5 size-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-100" />
      ) : (
        <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      )}
      <div role="status" className="min-w-0 flex-1">
        <p className="font-extrabold">{t(isOpen ? 'merchant.store.open' : 'merchant.store.closed')}</p>
        <p className="text-hint text-muted-foreground">{statusLine(t, locale, status)}</p>
      </div>
      <Switch
        checked={!store.isPaused}
        onCheckedChange={(isOn) => pause.mutate(!isOn)}
        label={t('merchant.store.accepting')}
        pending={pause.isPending}
      />
    </Card>
  )
}
