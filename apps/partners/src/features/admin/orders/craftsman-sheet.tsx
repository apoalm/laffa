import { type AdminService, type CenterCraftsman, centerCraftsmenQuery } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { PickSheet } from './pick-sheet'

type CraftsmanSheetProps = { service: AdminService; pending: boolean; onAnswer(craftsman: CenterCraftsman): void; onClose(): void }

/** Who can take a request: the craftsmen of its trade and town who are nowhere else at that time. */
export function CraftsmanSheet({ service, ...props }: CraftsmanSheetProps) {
  const { t } = useTranslation()
  const query = useQuery({ ...centerCraftsmenQuery(useSupabase(), service), gcTime: 0 })
  return (
    <PickSheet
      {...props}
      hint={t('admin.craft.assignBody')}
      confirmLabel={t('admin.craft.assignConfirm')}
      query={query}
      people={query.data?.filter(({ id }) => id !== service.craftsman?.id) ?? []}
      stateOf={({ isAvailable, hasNow, hasVisits }) => t(!isAvailable ? 'admin.craft.off' : hasNow ? 'admin.craft.hasNow' : hasVisits ? 'admin.craft.hasVisits' : 'admin.craft.free')}
      emptyText={t('admin.craft.noCraftsmen')}
      goneText={t('errors.craftsman_not_available')}
      note={t('admin.craft.assignHint')}
    />
  )
}
