import type { Locale } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { bootstrapQuery } from '../../lib/bootstrap.functions'
import { setLocale } from '../../lib/locale.functions'

/** Saves the visitor's choice, then shows the whole page in it without a reload. */
export function useChangeLocale() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const router = useRouter()

  return async (locale: Locale) => {
    try {
      await setLocale({ data: locale })
    } catch {
      toast.error(t('common.languageFailed'))
      return
    }
    queryClient.setQueryData(bootstrapQuery.queryKey, (current) => current && { ...current, locale })
    await router.invalidate()
  }
}
