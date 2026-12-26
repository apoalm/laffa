import { type Partner, PARTNERS_KEY, partnersQuery, reviewPartner } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'

/** What the admin saw is no longer what there is. */
export const isOutdated = (error: Error) =>
  error instanceof AppError && (error.code === 'application_changed' || error.code === 'partner_not_found')

/** Asks whether this partner is still the open one. If the admin has gone on meanwhile, nothing may move them. */
export function useIsOpen(partnerId: string) {
  const router = useRouter()
  return () => Boolean(router.matchRoute({ to: '/admin/partners/$partnerId', params: { partnerId } }))
}

/** Approves or rejects one partner, then opens the next one who waits. */
export function useReview(partner: Partner, name: string) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const isOpen = useIsOpen(partner.id)
  const isWide = useIsWide()
  const { queryKey } = partnersQuery(client, 'waiting')

  /** Takes the partner out of the list at once, and returns who comes after them. */
  function takeOut() {
    const waiting = queryClient.getQueryData(queryKey)?.pages.flat() ?? []
    const index = waiting.findIndex(({ id }) => id === partner.id)
    queryClient.setQueryData(
      queryKey,
      (list) => list && { ...list, pages: list.pages.map((page) => page.filter(({ id }) => id !== partner.id)) },
    )
    const others = waiting.filter(({ id }) => id !== partner.id)
    return others[Math.max(index, 0)] ?? others[0]
  }

  return useMutation({
    mutationFn: ({ reason }: { reason?: string }) =>
      reviewPartner(client, { id: partner.id, submittedAt: partner.submittedAt, approve: reason === undefined, reason }),
    async onSuccess(_, { reason }) {
      toast.success(t(reason === undefined ? 'admin.partners.approved' : 'admin.partners.rejected', { name }))
      const next = takeOut()
      if (isOpen()) {
        const search = { tab: 'waiting' } as const
        await (isWide && next
          ? navigate({ to: '/admin/partners/$partnerId', params: { partnerId: next.id }, search, replace: true })
          : navigate({ to: '/admin/partners', search, replace: true }))
      }
      void queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
    onError(error, { reason }) {
      // While the reason is being written, the sheet itself says what is wrong.
      if (reason !== undefined && !isOutdated(error)) return
      toast.error(t(`errors.${error instanceof AppError ? error.code : 'unknown'}`))
      if (isOutdated(error)) void queryClient.invalidateQueries({ queryKey: PARTNERS_KEY })
    },
  })
}
