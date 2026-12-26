import { type Address, ADDRESSES_KEY, deleteAddress } from '@laffa/api'
import { AppError, formatPhone } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ConfirmDialog } from '@laffa/ui/components/confirm-dialog'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { toast } from '@laffa/ui/components/toaster'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { MapPin, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useAddressText } from './address-text'
import { useAddresses } from './use-addresses'

/** Where an address is. The area is named by us, and the rest by the customer, perhaps in another language. */
export function AddressLines({ address, isClosed = !address.zone }: { address: Address; isClosed?: boolean }) {
  const { t } = useTranslation()
  const { zoneOf, streetOf } = useAddressText()
  const zone = zoneOf(address)
  return (
    <>
      <span className="block text-small text-muted-foreground wrap-anywhere">
        {zone && `${zone} · `}
        <bdi>{streetOf(address)}</bdi>
      </span>
      <span className="block text-small">
        <bdi dir="ltr">{formatPhone(address.phone)}</bdi>
      </span>
      {isClosed && <span className="block text-small font-semibold text-danger">{t(address.zone ? 'address.otherTown' : 'address.closedZone')}</span>}
    </>
  )
}

function Row({ address, onDelete }: { address: Address; onDelete(): void }) {
  const { t } = useTranslation()
  const { labelOf } = useAddressText()
  const label = labelOf(address.label)
  return (
    <li>
      <Card className="flex gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
          <MapPin aria-hidden className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-option font-extrabold wrap-anywhere">
            <bdi>{label}</bdi>
          </p>
          <AddressLines address={address} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button asChild variant="secondary" className="px-4 text-small">
              <Link to="/account/addresses/$addressId" params={{ addressId: address.id }} aria-label={`${t('common.edit')} ${label}`}>
                <Pencil aria-hidden />
                {t('common.edit')}
              </Link>
            </Button>
            <Button type="button" variant="ghost" aria-label={`${t('address.delete')} ${label}`} onClick={onDelete} className="px-4 text-small text-danger">
              <Trash2 aria-hidden />
              {t('address.delete')}
            </Button>
          </div>
        </div>
      </Card>
    </li>
  )
}

export function AddressList({ userId }: { userId: string }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data, error, isFetching, refetch } = useAddresses(userId)
  const [asked, setAsked] = useState<string | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => deleteAddress(client, id),
    onSuccess: () => toast.success(t('address.deleted')),
    onError: (failure) => toast.error(t(`errors.${failure instanceof AppError ? failure.code : 'unknown'}`)),
    // Also after a failure: another tab may have deleted it.
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ADDRESSES_KEY })
      setAsked(null)
    },
  })

  if (!data) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading rows={2} />
  if (data.length === 0) return <EmptyState icon={MapPin} title={t('address.empty')} description={t('address.emptyBody')} />
  return (
    <>
      <ul aria-label={t('address.mine')} className="flex flex-col gap-3">
        {data.map((address) => (
          <Row key={address.id} address={address} onDelete={() => setAsked(address.id)} />
        ))}
      </ul>
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={(open) => !open && setAsked(null)}
        icon={Trash2}
        tone="red"
        title={t('address.deleteTitle')}
        confirmLabel={t('address.delete')}
        onConfirm={() => asked !== null && remove.mutate(asked)}
        cancelLabel={t('address.keep')}
        pending={remove.isPending}
      >
        {t('address.deleteBody')}
      </ConfirmDialog>
    </>
  )
}
