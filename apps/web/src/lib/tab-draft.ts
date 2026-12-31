import { isAccountUnknown } from '@laffa/web-core/lib/bootstrap'
import { getRouteApi } from '@tanstack/react-router'
import { useEffect } from 'react'
import { z } from 'zod'

// A phone with little memory closes the page while its owner looks for the code in their messages. What they
// typed waits in this tab. A guest's draft goes on to whoever signs in, and nobody sees that of another account.
// Until a new account has a name, its owner is still a guest to the pages, and so is their draft.

export type TabDraft<T> = {
  /** Null if there is none for this account, or for a guest. */
  read(userId: string | null): T | null
  save(userId: string | null, values: T): void
  clear(): void
}

export function createTabDraft<T>(key: string, values: z.ZodType<T>): TabDraft<T> {
  const schema = z.object({ userId: z.string().nullable(), values })

  // Storage can be blocked. The form works without it.

  function clear() {
    try {
      sessionStorage.removeItem(key)
    } catch {
      // As above.
    }
  }

  function save(userId: string | null, next: T) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ userId, values: next }))
    } catch {
      // As above.
    }
  }

  function read(userId: string | null): T | null {
    try {
      const draft = schema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? 'null'))
      if (!draft.success) return null
      if (draft.data.userId === userId) return draft.data.values
      if (draft.data.userId !== null) {
        clear()
        return null
      }
      // From now on it leaves with this account.
      save(userId, draft.data.values)
      return draft.data.values
    } catch {
      return null
    }
  }

  return { read, save, clear }
}

const root = getRouteApi('__root__')

/** Reading them is what sorts them out, as soon as somebody signs in or out. */
export function useOwnDraftsOnly(drafts: readonly Pick<TabDraft<unknown>, 'read'>[]) {
  // Missing only if the page data itself failed to load.
  const userId = root.useRouteContext({
    select: ({ bootstrap }) =>
      !bootstrap || isAccountUnknown(bootstrap) || bootstrap.profile?.status === 'incomplete' ? undefined : (bootstrap.profile?.id ?? null),
  })
  useEffect(() => {
    if (userId !== undefined) drafts.forEach((draft) => draft.read(userId))
  }, [userId, drafts])
}
