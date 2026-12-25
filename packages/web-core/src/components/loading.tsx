import { Skeleton } from '@laffa/ui/components/skeleton'
import { useTranslation } from 'react-i18next'

/** Gray shapes while the data of a page loads. */
export function Loading({ rows = 3 }: { rows?: number }) {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t('common.loading')} className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-24 rounded-xl" />
      ))}
    </div>
  )
}
