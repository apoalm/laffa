import { ChoiceCards } from '@laffa/ui/components/choice-cards'
import { Card } from '@laffa/ui/components/card'
import { FieldError } from '@laffa/ui/components/field-error'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { Plus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { Checkout } from '../cart/use-checkout'
import { AddressFields, type Visitor } from './address-form'
import { AddressLines } from './address-list'
import { useAddressText } from './address-text'

/** Where the order goes: an address they have, or a new one. On a wide screen they may stand in two columns. */
export function AddressChoice({ checkout, title, isInColumns, visitor }: { checkout: Checkout; title?: string; isInColumns?: boolean; visitor?: Visitor }) {
  const { t } = useTranslation()
  const { labelOf } = useAddressText()
  const titleId = useId()
  const errorId = useId()
  const { customer, isUnknown, center, towns, addresses, saved, isUsable, address, isNew, mustChoose, choose, chooseNew, form } = checkout

  function content() {
    const failed = customer && !saved && addresses.isError ? addresses : isNew && !center && towns.isError ? towns : null
    if (failed) return <LoadFailed error={failed.error} isRetrying={failed.isFetching} onRetry={() => void failed.refetch()} />
    if (isUnknown || !saved || (isNew && !towns.data)) return <Loading rows={1} />
    return (
      <>
        {saved.length > 0 && (
          <ChoiceCards
            labelledBy={titleId}
            value={address?.id ?? null}
            onChange={choose}
            className={isInColumns ? 'lg:grid lg:grid-cols-2' : undefined}
            options={saved.map((one) => ({
              value: one.id,
              label: labelOf(one.label),
              disabled: !isUsable(one),
              children: <AddressLines address={one} isClosed={!isUsable(one)} />,
            }))}
          />
        )}
        {mustChoose && <FieldError id={errorId}>{t('errors.choice_required')}</FieldError>}
        {!isNew ? (
          <button
            type="button"
            onClick={chooseNew}
            className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-input px-3 text-option font-extrabold text-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus aria-hidden className="size-5" />
            {t('address.new')}
          </button>
        ) : (
          center && <AddressFields form={form} zones={center.zones} visitor={visitor} />
        )}
      </>
    )
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 id={titleId} className="text-title font-extrabold">
        {title ?? t('address.deliverTo')}
      </h2>
      {content()}
    </Card>
  )
}
