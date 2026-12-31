import { signedMediaQuery } from '@laffa/api'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

/** A photo that only its owner, and whoever it was sent to, may open. */
export function PrivatePhoto({ path, label }: { path: string; label: string }) {
  const { t } = useTranslation()
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  if (!link.data) return <Skeleton className="size-16 rounded-lg" />
  return (
    <div className="size-16 shrink-0">
      <ZoomPhoto
        label={label}
        src={link.data}
        openLabel={t('upload.open', { name: label })}
        closeLabel={t('common.close')}
        // The link lives for a few minutes, and the page may be open for longer.
        onError={() => link.isStale && void link.refetch()}
        className="h-16"
      />
    </div>
  )
}
