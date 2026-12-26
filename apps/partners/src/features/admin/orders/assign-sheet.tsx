import { type AdminOrder, centerDriversQuery, type CenterDriver } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Sheet } from '@laffa/ui/components/sheet'
import { Button } from '@laffa/ui/components/button'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CallLink } from '../../orders/call-link'

type AssignSheetProps = {
  order: Pick<AdminOrder, 'center' | 'payCents' | 'driver'>
  pending: boolean
  onAnswer(driver: CenterDriver): void
  onClose(): void
}

/** The drivers of the center, with who is free. The admin calls one before they choose. Render it only while it is open. */
export function AssignSheet({ order, pending, onAnswer, onClose }: AssignSheetProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const query = useQuery(centerDriversQuery(useSupabase(), order.center.id))
  const drivers = query.data?.drivers.filter(({ id }) => id !== order.driver?.id)
  const about = { title: t('admin.orders.assignTitle'), hint: t('admin.orders.assignBody', { amount: formatPrice(order.payCents, locale) }) }
  if (query.data && drivers && drivers.length > 0) {
    return <Choice drivers={drivers} maxOpenOrders={query.data.maxOpenOrders} about={about} pending={pending} onAnswer={onAnswer} onClose={onClose} />
  }
  return (
    <Sheet open onOpenChange={onClose} {...about}>
      {query.data ? (
        <p className="py-4 text-center text-muted-foreground">{t('admin.orders.noDrivers')}</p>
      ) : query.isError ? (
        <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
      ) : (
        <Loading />
      )}
      <Button type="button" variant="ghost" block onClick={onClose}>
        {t('common.back')}
      </Button>
    </Sheet>
  )
}

type ChoiceProps = Omit<AssignSheetProps, 'order'> & { drivers: CenterDriver[]; maxOpenOrders: number; about: { title: string; hint: string } }

function Choice({ drivers, maxOpenOrders, about, pending, onAnswer, onClose }: ChoiceProps) {
  const { t } = useTranslation()
  // The best one at first. The list may change its order later, but not the choice.
  const [chosenId, setChosenId] = useState<string | null>(drivers[0]?.id ?? null)
  const [isMissing, setIsMissing] = useState(false)
  // Gone if they were suspended in the meantime. Nobody takes their place without the admin.
  const chosen = drivers.find(({ id }) => id === chosenId)
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      {...about}
      confirmLabel={t('admin.orders.assignConfirm')}
      cancelLabel={t('common.back')}
      pending={pending}
      error={isMissing && !chosen ? t('errors.driver_not_available') : undefined}
      onConfirm={() => (chosen ? onAnswer(chosen) : setIsMissing(true))}
    >
      <ChoiceList<string>
        label={about.title}
        value={chosen?.id ?? null}
        onChange={setChosenId}
        rowClassName="py-2"
        options={drivers.map(({ id, name, phone, isAvailable, openOrders }) => ({
          value: id,
          label: name,
          hint: t(isAvailable ? 'admin.orders.available' : 'admin.orders.unavailable', { open: openOrders, max: maxOpenOrders }),
          extra: phone && <CallLink phone={phone} label={t('admin.orders.callFor', { name })} text={t('admin.orders.call')} />,
        }))}
      />
    </ConfirmSheet>
  )
}
