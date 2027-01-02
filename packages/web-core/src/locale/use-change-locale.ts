import type { Locale } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { changeCachedLocale } from '../lib/bootstrap-client'
import { limitedCall } from '../lib/limited-call'
import { useSite } from '../site'

const mutationKey = ['change-locale']

/** Saves the visitor's choice, then shows the whole page in it without a reload. */
export function useChangeLocale() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const router = useRouter()
  const { setLocale } = useSite()
  // Shared, so that whatever offers the language on a page waits for the same answer.
  const pending = useIsMutating({ mutationKey }) > 0

  const { mutate: changeLocale } = useMutation({
    mutationKey,
    async mutationFn(locale: Locale) {
      await limitedCall((signal) => setLocale({ data: locale, signal }))
      changeCachedLocale(queryClient, locale)
      await router.invalidate()
    },
    onError: () => toast.error(t('common.languageFailed')),
  })
  return { changeLocale, pending }
}
