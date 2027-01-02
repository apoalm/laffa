import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useBlocker } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const unsaved = new Set<object>()
/** True while a form on the page has something that is not saved. */
export const hasUnsaved = () => unsaved.size > 0

/**
 * Asks before a page is left with something that is not saved. Render the sheet anywhere in the form, and
 * call `release` before going away on purpose, such as after saving. A sheet over a form asks for both of them.
 */
export function useUnsaved(isDirty: boolean) {
  const { t } = useTranslation()
  const isReleased = useRef(false)
  const [form] = useState(() => ({}))
  useEffect(() => {
    if (!isDirty) return
    unsaved.add(form)
    return () => void unsaved.delete(form)
  }, [isDirty, form])
  const blocker = useBlocker({
    // Filters are part of the address too, and changing one leaves nothing.
    shouldBlockFn: ({ current, next }) => isDirty && !isReleased.current && [...unsaved].at(-1) === form && current.pathname !== next.pathname,
    enableBeforeUnload: () => isDirty && !isReleased.current,
    withResolver: true,
  })
  return {
    release() {
      isReleased.current = true
    },
    sheet: (
      <ConfirmSheet
        open={blocker.status === 'blocked'}
        onOpenChange={(isOpen) => {
          if (!isOpen) blocker.reset?.()
        }}
        title={t('dashboard.unsavedTitle')}
        hint={t('dashboard.unsavedBody')}
        confirmLabel={t('dashboard.leave')}
        cancelLabel={t('dashboard.stay')}
        danger
        onConfirm={() => blocker.proceed?.()}
      />
    ),
  }
}
