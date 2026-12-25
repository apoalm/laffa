import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useBlocker } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

const unsaved = new Set<object>()
/** True while a form on the page has something that is not saved. */
export const hasUnsaved = () => unsaved.size > 0

/**
 * Asks before a page is left with something that is not saved. Render the sheet anywhere in the form, and
 * call `release` before going away on purpose, such as after saving.
 */
export function useUnsaved(isDirty: boolean) {
  const { t } = useTranslation()
  const isReleased = useRef(false)
  useEffect(() => {
    if (!isDirty) return
    const form = {}
    unsaved.add(form)
    return () => void unsaved.delete(form)
  }, [isDirty])
  const blocker = useBlocker({
    // Filters are part of the address too, and changing one leaves nothing.
    shouldBlockFn: ({ current, next }) => isDirty && !isReleased.current && current.pathname !== next.pathname,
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
