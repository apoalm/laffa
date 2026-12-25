import { type PlatformSettings, platformSettingsQuery, savePlatformSettings } from '@laffa/api'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useTranslation } from 'react-i18next'

import { useChange } from '../../dashboard/use-change'

/** Saves the columns of one card. */
export function useSaveCard() {
  const { t } = useTranslation()
  const client = useSupabase()
  const { mutate, isPending } = useChange(platformSettingsQuery(client).queryKey, (columns: Partial<PlatformSettings>) =>
    savePlatformSettings(client, columns),
  )
  return { isPending, save: (columns: Partial<PlatformSettings>) => mutate(columns, { onSuccess: () => toast.success(t('common.saved')) }) }
}
