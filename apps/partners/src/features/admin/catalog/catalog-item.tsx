import { useQuery, type UseQueryOptions } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '../../../components/load-failed'
import { Loading } from '../../../components/loading'
import { Detail } from '../shell/detail'

type CatalogItemProps<T, Key extends readonly unknown[]> = {
  /** From the address: a number, or "new". */
  id: string
  /** The whole list, which the page has already. */
  query: UseQueryOptions<T[], Error, T[], Key>
  onClose(): void
  /** Gets nothing for a new item. */
  children(item: T | undefined, items: T[]): ReactNode
}

/** Finds what is open in a list that is loaded as a whole. */
export function CatalogItem<T extends { id: number }, Key extends readonly unknown[]>({
  id,
  query,
  onClose,
  children,
}: CatalogItemProps<T, Key>) {
  const { t } = useTranslation()
  const list = useQuery(query)
  const item = list.data?.find((one) => String(one.id) === id)
  if (list.data && (item || id === 'new')) return children(item, list.data)
  return (
    <Detail onClose={onClose}>
      {list.data ? (
        <p className="py-8 text-center text-muted-foreground">{t('admin.sections.pick')}</p>
      ) : list.isError ? (
        <LoadFailed error={list.error} isRetrying={list.isFetching} onRetry={() => void list.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
