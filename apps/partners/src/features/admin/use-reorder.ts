import { reorder } from '@laffa/api'
import { AppError } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

type ListName = Parameters<typeof reorder>[1]

/**
 * Moves an item of a list one step. The list on the screen changes at once, and each new order is saved as a
 * whole after the one before it, so quick presses cannot overtake each other.
 */
export function useReorder(list: ListName, queryKey: QueryKey) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const mutationKey = ['reorder', list]
  const { mutate } = useMutation({
    mutationKey,
    scope: { id: mutationKey.join('-') },
    mutationFn: (ids: number[]) => reorder(client, list, ids),
    onError: (error) => toast.error(t(`errors.${error instanceof AppError ? error.code : 'unknown'}`)),
    onSettled() {
      // The answer to an earlier press would undo the later ones.
      if (queryClient.isMutating({ mutationKey }) === 1) void queryClient.invalidateQueries({ queryKey })
    },
  })

  return (id: number, step: -1 | 1) => {
    const items = queryClient.getQueryData<{ id: number }[]>(queryKey) ?? []
    const from = items.findIndex((item) => item.id === id)
    const other = items[from + step]
    if (from < 0 || !other) return
    const moved = items.with(from + step, items[from]!).with(from, other)
    void queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData(queryKey, moved)
    mutate(moved.map((item) => item.id))
  }
}
