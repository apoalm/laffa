import type { BaseSyntheticEvent } from 'react'

/**
 * Brings the first mistake into sight, from the top of the form. Use it as the second function of
 * handleSubmit, with `shouldFocusError: false`: React Hook Form itself only knows fields that take the focus,
 * and skips choices such as trades and icons.
 */
export function showFirstError(_errors: unknown, event?: BaseSyntheticEvent) {
  const form = event?.target as HTMLElement | undefined
  // The messages are not on the page yet, and on a slow phone not in the next frame either.
  const look = (frames: number) => {
    const first = form?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')
    if (!first) {
      if (frames > 0) requestAnimationFrame(() => look(frames - 1))
      return
    }
    if (first.matches('[aria-invalid="true"]')) first.focus({ preventScroll: true })
    first.scrollIntoView({ block: 'center' })
  }
  requestAnimationFrame(() => look(30))
}
