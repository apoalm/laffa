import { type Partner, PARTNERS_KEY, setAccountStatus, SUBSCRIPTIONS_KEY, WALLET_KEY } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { partnerName } from './partner-detail'
import { isOutdated, useIsOpen } from './use-review'

/** Stops an approved partner from working, or lets them work again. */
export function StatusActions({ partner }: { partner: Partner }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const isOpen = useIsOpen(partner.id)
  const [isAsking, setIsAsking] = useState(false)
  const name = partnerName(partner)
  const isActive = partner.status === 'active'

  const change = useMutation({
    mutationFn: () => setAccountStatus(client, partner.id, isActive ? 'suspended' : 'active'),
    async onSuccess() {
      setIsAsking(false)
      toast.success(t(isActive ? 'admin.partners.suspended' : 'admin.partners.restored', { name }))
      // The partner stays open, in the tab where they are now.
      if (isOpen()) {
        await navigate({
          to: '/admin/partners/$partnerId',
          params: { partnerId: partner.id },
          search: { tab: isActive ? 'suspended' : 'active' },
          replace: true,
        })
      }
      if (partner.craftsman) {
        // Only active accounts are counted there, and one that comes back may pay for its month at once.
        void queryClient.invalidateQueries({ queryKey: SUBSCRIPTIONS_KEY })
        void queryClient.invalidateQueries({ queryKey: WALLET_KEY })
      }
      // Until this is done, the button would offer the same change again.
      await queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
    onError(error) {
      // The sheet says it itself.
      if (!isActive) toast.error(t(`errors.${error instanceof AppError ? error.code : 'unknown'}`))
      if (isOutdated(error)) void queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
  })
  const { error } = change

  if (!isActive) {
    return (
      <Button variant="outline" loading={change.isPending} onClick={() => change.mutate()}>
        {t('admin.partners.restore')}
      </Button>
    )
  }
  return (
    <>
      <Button
        variant="outline"
        loading={change.isPending && !isAsking}
        onClick={() => {
          change.reset()
          setIsAsking(true)
        }}
        className="text-danger"
      >
        {t('admin.partners.suspend')}
      </Button>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('admin.partners.suspendTitle', { name })}
        hint={t('admin.partners.suspendBody')}
        confirmLabel={t('admin.partners.suspend')}
        cancelLabel={t('common.back')}
        danger
        pending={change.isPending}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onConfirm={() => change.mutate()}
      />
    </>
  )
}
