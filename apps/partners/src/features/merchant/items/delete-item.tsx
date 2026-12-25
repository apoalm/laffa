import { deleteProduct, MENU_KEY, OFFERS_KEY, offersQuery, type Product } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useMyStore } from '../shell/my-store'

/** `onDeleted` leaves the page of the item, before the list is read again without it. */
export function DeleteItem({ product, onDeleted }: { product: Product; onDeleted(): Promise<void> }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const store = useMyStore()
  const { data: offers = [] } = useQuery(offersQuery(client, store.id))
  const [isAsking, setIsAsking] = useState(false)
  const remove = useMutation({
    mutationFn: () => deleteProduct(client, product.id),
    async onSuccess() {
      toast.success(t('merchant.items.deleted'))
      await onDeleted()
      void queryClient.invalidateQueries({ queryKey: MENU_KEY })
      void queryClient.invalidateQueries({ queryKey: OFFERS_KEY })
    },
  })
  const { error } = remove
  const hasOffers = offers.some((offer) => offer.product_id === product.id)
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          remove.reset()
          setIsAsking(true)
        }}
        className="text-danger"
      >
        {t('merchant.items.delete')}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('merchant.items.deleteTitle', { name: product.name })}
        hint={t(hasOffers ? 'merchant.items.deleteWithOffers' : 'merchant.items.deleteBody')}
        confirmLabel={t('merchant.items.delete')}
        cancelLabel={t('common.back')}
        danger
        pending={remove.isPending}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onConfirm={() => remove.mutate()}
      />
    </>
  )
}
