import type { Application, PartnerRole } from '@laffa/shared'

/** The fields as they stand, valid or not. */
export type ApplicationValues = Partial<Application>

const PREFIX = 'laffa-application:'
const keyOf = (userId: string) => PREFIX + userId

// A phone with little memory closes the page while its camera is open. What was typed and uploaded waits in
// this tab for the page to come back. It holds paths of photos, never the photos.

/** The draft of this account, for this role. Drafts of anybody else who used the tab are deleted. */
export function readDraft(userId: string, role: PartnerRole): ApplicationValues | null {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(PREFIX) && key !== keyOf(userId)) sessionStorage.removeItem(key)
    }
    const draft = JSON.parse(sessionStorage.getItem(keyOf(userId)) ?? 'null') as { role: PartnerRole; values: ApplicationValues } | null
    return draft?.role === role ? draft.values : null
  } catch {
    // Storage can be blocked. The form works without it.
    return null
  }
}

export function saveDraft(userId: string, role: PartnerRole, values: ApplicationValues) {
  try {
    sessionStorage.setItem(keyOf(userId), JSON.stringify({ role, values }))
  } catch {
    // As above.
  }
}

export function clearDraft(userId: string) {
  try {
    sessionStorage.removeItem(keyOf(userId))
  } catch {
    // As above.
  }
}
