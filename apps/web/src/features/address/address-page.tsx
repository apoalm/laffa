import type { Address } from '@laffa/api'
import type { AddressValues, SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useMutation } from '@tanstack/react-query'
import { Link, useCanGoBack, useLocation, useRouter } from '@tanstack/react-router'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { findPlace, townSearch } from '../place/place'
import { usePlace } from '../place/use-place'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { AddressFields, type AddressText, newAddress, textOf, useAddressForm } from './address-form'
import { useAddresses, useSaveAddress } from './use-addresses'

type EditorProps = { customer: SessionProfile; id?: string; start: AddressText; zones: Parameters<typeof AddressFields>[0]['zones'] }

function Editor({ customer, id, start, zones }: EditorProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const form = useAddressForm(start)
  const save = useSaveAddress()
  const change = useMutation({
    mutationFn: (values: AddressValues) => save(customer.id, values, id),
    onSuccess() {
      toast.success(t('common.saved'))
      if (canGoBack) router.history.back()
      else void router.navigate({ to: '/account/addresses', replace: true })
    },
  })
  return (
    <form noValidate onSubmit={(event) => void form.handleSubmit((values) => change.mutate(values))(event)} className="flex flex-1 flex-col gap-4">
      <Card>
        <AddressFields form={form} zones={zones} />
      </Card>
      <BottomBar>
        {change.isError && <Problem error={change.error} />}
        <Button type="submit" block loading={change.isPending}>
          {t('common.save')}
        </Button>
      </BottomBar>
    </form>
  )
}

/** Adds an address, or changes the one with this id. */
export function AddressPage({ customer, id }: { customer: SessionProfile; id?: string }) {
  const { t } = useTranslation()
  const href = useLocation({ select: (location) => location.href })
  const { place, zone, towns } = usePlace()
  const list = useAddresses(customer.id)
  const address: Address | undefined = id === undefined ? undefined : list.data?.find((one) => one.id === id)
  // An address stays in its town. If that closed, it moves to the one that was chosen.
  const centerId = address?.zone?.centerId ?? place?.centerId
  const { center } = findPlace(towns.data, centerId === undefined ? null : { centerId, zoneId: null })
  const failed = towns.isError && !towns.data ? towns : id !== undefined && list.isError && !list.data ? list : null

  function content() {
    if (failed) return <LoadFailed error={failed.error} isRetrying={failed.isFetching} onRetry={() => void failed.refetch()} />
    if (!towns.data || (id !== undefined && !list.data)) return <Loading />
    if (id !== undefined && !address) {
      return (
        <EmptyState
          icon={MapPin}
          title={t('errors.address_not_found')}
          action={
            <Button asChild>
              <Link to="/account/addresses">{t('address.mine')}</Link>
            </Button>
          }
        />
      )
    }
    if (!center) {
      return (
        <Button asChild block>
          <Link to="/town" search={townSearch(href)}>
            {t('place.townFirst')}
          </Link>
        </Button>
      )
    }
    const start = address ? textOf(address) : newAddress(t('address.home'), zone?.id ?? null, customer.phone)
    return <Editor customer={customer} id={id} start={start} zones={center.zones} />
  }

  return (
    <ShopShell
      header={<TitleBar hasBack title={t(id === undefined ? 'address.new' : 'address.edit')} />}
      hasNav={false}
      hasCart={false}
      className="flex flex-col lg:block"
    >
      <div className="flex flex-1 flex-col lg:max-w-120">{content()}</div>
    </ShopShell>
  )
}
