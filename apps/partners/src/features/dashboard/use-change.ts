import { AppError } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

/**
 * A write of an admin. It is pending until what it changed is read again, so a switch does not jump back
 * in between. Pass `quiet` if the form itself says what went wrong. `onDone` runs also after the page is gone.
 */
export function useChange<T, Result>(queryKey: QueryKey, change: (value: T) => Promise<Result>, { quiet, onDone }: { quiet?: boolean; onDone?(value: T): void } = {},
) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  return useMutation({
    async mutationFn(value: T) {
      try {
        return await change(value)
      } finally {
        // Also after a failure: what is on the screen may be old.
        await queryClient.invalidateQueries({ queryKey })
      }
    },
    onSuccess: (_, value) => onDone?.(value),
    onError(error) {
      if (!quiet) toast.error(t(`errors.${error instanceof AppError ? error.code : 'unknown'}`))
    },
  })
}
