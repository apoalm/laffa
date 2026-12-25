import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { EmptyState } from '@laffa/ui/components/empty-state'
import { WifiOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

type LoadFailedProps = { error: unknown; isRetrying: boolean; onRetry(): void }

/** In the place of data that did not load. */
export function LoadFailed({ error, isRetrying, onRetry }: LoadFailedProps) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="py-8">
      <EmptyState
        icon={WifiOff}
        tone="red"
        title={t('common.loadFailed')}
        description={t(`errors.${error instanceof AppError ? error.code : 'unknown'}`)}
        action={
          <Button type="button" loading={isRetrying} onClick={onRetry}>
            {t('common.retry')}
          </Button>
        }
      />
    </div>
  )
}
