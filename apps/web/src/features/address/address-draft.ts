import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'

import type { AddressText } from './address-form'

// A phone with little memory closes the page while its owner looks for the code in their messages. What they
// typed waits in this tab. A guest's draft goes on to whoever signs in, and nobody sees that of another account.

const KEY = 'laffa-address'

const draftSchema = z.object({
  userId: z.string().nullable(),
  values: z.object({
    label: z.string(),
    zoneId: z.number().nullable(),
    street: z.string(),
    landmark: z.string(),
    floor: z.string(),
    phone: z.string(),
    location: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  }),
})

// Storage can be blocked. The form works without it.

export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // As above.
  }
}

export function saveDraft(userId: string | null, values: AddressText) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ userId, values }))
  } catch {
    // As above.
  }
}

export function readDraft(userId: string | null): AddressText | null {
  try {
    const draft = draftSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'))
    if (!draft.success) return null
    if (draft.data.userId === userId) return draft.data.values
    if (draft.data.userId !== null) {
      clearDraft()
      return null
    }
    // From now on it leaves with this account.
    saveDraft(userId, draft.data.values)
    return draft.data.values
  } catch {
    return null
  }
}

const root = getRouteApi('__root__')

/** Reading it is what sorts it out, as soon as somebody signs in or out. */
export function useOwnDraftOnly() {
  // Missing only if the page data itself failed to load.
  const userId = root.useRouteContext({
    select: ({ bootstrap }) => (!bootstrap || isAccountUnknown(bootstrap) ? undefined : (bootstrap.profile?.id ?? null)),
  })
  useEffect(() => {
    if (userId !== undefined) readDraft(userId)
  }, [userId])
}
