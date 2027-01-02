import { formatNumber } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Loading } from '@laffa/web-core/components/loading'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { ClientOnly, Link } from '@tanstack/react-router'
import { ChevronRight, MapPinHouse, Plus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { AddressList } from '../address/address-list'
import { useAddresses } from '../address/use-addresses'
import { SettingsRow } from '@laffa/web-core/components/settings-row'

function Count({ userId }: { userId: string }) {
  const locale = useLocale()
  const { data } = useAddresses(userId)
  return data && <span className="text-small text-muted-foreground">{formatNumber(data.length, locale)}</span>
}

/** On a phone the addresses have a page of their own. */
export function AddressesRow({ userId, className }: { userId: string; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={className}>
      <Link
        to="/account/addresses"
        className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <SettingsRow icon={MapPinHouse} label={t('address.mine')}>
          <ClientOnly>
            <Count userId={userId} />
          </ClientOnly>
          <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
        </SettingsRow>
      </Link>
    </div>
  )
}

/** On a wide screen they stand beside the account. */
export function AddressesSection({ userId, className }: { userId: string; className?: string }) {
  const { t } = useTranslation()
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-h3">
          {t('address.mine')}
        </h2>
        <Button asChild variant="secondary">
          <Link to="/account/addresses/$addressId" params={{ addressId: 'new' }}>
            <Plus aria-hidden />
            {t('address.new')}
          </Link>
        </Button>
      </div>
      <ClientOnly fallback={<Loading rows={2} />}>
        <AddressList userId={userId} />
      </ClientOnly>
    </section>
  )
}
