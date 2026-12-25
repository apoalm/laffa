import { useQuery, type UseQueryOptions } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { Detail } from './detail'

type ListItemProps<T, Key extends readonly unknown[]> = {
  /** From the address: a number, or "new". */
  id: string
  /** The whole list, which the page has already. */
  query: UseQueryOptions<T[], Error, T[], Key>
  /** Says to choose from the list, if there is no such item. */
  pick: string
  onClose(): void
  /** Gets nothing for a new item. */
  children(item: T | undefined, items: T[]): ReactNode
}

/** Finds what is open in a list that is loaded as a whole. */
export function ListItem<T extends { id: number | string }, Key extends readonly unknown[]>({
  id,
  query,
  pick,
  onClose,
  children,
}: ListItemProps<T, Key>) {
  const list = useQuery(query)
  const item = list.data?.find((one) => String(one.id) === id)
  if (list.data && (item || id === 'new')) return children(item, list.data)
  return (
    <Detail onClose={onClose}>
      {list.data ? (
        <p className="py-8 text-center text-muted-foreground">{pick}</p>
      ) : list.isError ? (
        <LoadFailed error={list.error} isRetrying={list.isFetching} onRetry={() => void list.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
