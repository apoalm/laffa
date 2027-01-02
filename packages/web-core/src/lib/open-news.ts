import { NOTIFICATIONS_KEY } from '@laffa/api'
import type { useRouter } from '@tanstack/react-router'

import type { RouterContext } from '../site'
import { bootstrapQuery } from './bootstrap-client'

/**
 * Goes to the page of a notification. A form with something unsaved asks first. If the page is open already, nothing would
 * happen there: so it reads its data again, such as the answer to a complaint, which it does not ask for by itself.
 */
export function openNews(router: ReturnType<typeof useRouter>, href: string) {
  const isHere = new URL(href, 'https://laffa.test').pathname === router.state.location.pathname
  void router.navigate({ href })
  if (!isHere) return
  const { queryClient } = router.options.context as RouterContext
  const others: readonly unknown[] = [bootstrapQuery.queryKey[0], NOTIFICATIONS_KEY[0]]
  void queryClient.invalidateQueries({ predicate: ({ queryKey }) => !others.includes(queryKey[0]) })
}
