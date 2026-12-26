import { type AdminOrder, centerDriversQuery, type CenterDriver } from '@laffa/api'
import { formatPrice } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { FieldError } from '@laffa/ui/components/field-error'
import { Sheet } from '@laffa/ui/components/sheet'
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
  // Read again each time: who was free for the last order says nothing about this one.
  const query = useQuery({ ...centerDriversQuery(useSupabase(), order.center.id), gcTime: 0 })
  const drivers = query.data?.drivers.filter(({ id }) => id !== order.driver?.id)
  const close = () => {
    if (!pending) onClose()
  }
  return (
    <Sheet
      open
      onOpenChange={close}
      title={t('admin.orders.assignTitle')}
      hint={t('admin.orders.assignBody', { amount: formatPrice(order.payCents, locale) })}
    >
      {query.data && drivers && drivers.length > 0 ? (
        <DriverChoice drivers={drivers} maxOpenOrders={query.data.maxOpenOrders} pending={pending} onAnswer={onAnswer} />
      ) : query.data ? (
        <p className="py-4 text-center text-muted-foreground">{t('admin.orders.noDrivers')}</p>
      ) : query.isError ? (
        <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
      ) : (
        <Loading />
      )}
      <Button type="button" variant="ghost" block onClick={close}>
        {t('common.back')}
      </Button>
    </Sheet>
  )
}

type DriverChoiceProps = Pick<AssignSheetProps, 'pending' | 'onAnswer'> & { drivers: CenterDriver[]; maxOpenOrders: number }

function DriverChoice({ drivers, maxOpenOrders, pending, onAnswer }: DriverChoiceProps) {
  const { t } = useTranslation()
  // The best one at first. What the others do is read again and again, and nobody may change places under a thumb.
  const [places, setPlaces] = useState(() => drivers.map(({ id }) => id))
  const added = drivers.filter(({ id }) => !places.includes(id)).map(({ id }) => id)
  if (added.length > 0) setPlaces([...places, ...added])
  const [chosenId, setChosenId] = useState(places[0])
  const [isMissing, setIsMissing] = useState(false)
  // Gone if they were suspended in the meantime. Nobody takes their place without the admin.
  const chosen = drivers.find(({ id }) => id === chosenId)
  return (
    <>
      <ChoiceList<string>
        label={t('admin.orders.assignTitle')}
        value={chosen?.id ?? null}
        onChange={setChosenId}
        rowClassName="py-2"
        options={drivers
          .toSorted((a, b) => places.indexOf(a.id) - places.indexOf(b.id))
          .map(({ id, name, phone, isAvailable, openOrders }) => ({
            value: id,
            label: name,
            hint: t(isAvailable ? 'admin.orders.available' : 'admin.orders.unavailable', { open: openOrders, max: maxOpenOrders }),
            // Whom they call is whom they mean. A link does not press the row that it is in.
            extra: phone && (
              <CallLink phone={phone} label={t('admin.orders.callFor', { name })} text={t('admin.orders.call')} onPress={() => setChosenId(id)} />
            ),
          }))}
      />
      {isMissing && !chosen && <FieldError id="driver-error">{t('errors.driver_not_available')}</FieldError>}
      <Button type="button" block className="mt-2" loading={pending} onClick={() => (chosen ? onAnswer(chosen) : setIsMissing(true))}>
        {t('admin.orders.assignConfirm')}
      </Button>
    </>
  )
}
