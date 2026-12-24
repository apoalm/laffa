import { signedMediaQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

type PrivatePhotoProps = {
  path: string
  label: string
  note?: string
  /** The height, and how the photo fills it. */
  className: string
}

/** A photo that only admins and its owner see, through a link that works for a few minutes. */
export function PrivatePhoto({ path, label, note, className }: PrivatePhotoProps) {
  const { t } = useTranslation()
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  /** The link that did not show a photo. */
  const [broken, setBroken] = useState<string>()
  const retry = async () => {
    await link.refetch()
    setBroken(undefined)
  }

  return (
    <figure className="min-w-0">
      {link.isError || (link.data && link.data === broken) ? (
        <Button
          variant="ghost"
          loading={link.isFetching}
          onClick={() => void retry()}
          className={cn('w-full rounded-lg bg-navy-50 px-3 text-small whitespace-normal', className)}
        >
          {t('admin.partners.photoFailed')}
        </Button>
      ) : link.data ? (
        <ZoomPhoto
          label={label}
          src={link.data}
          openLabel={t('upload.open', { name: label })}
          closeLabel={t('common.close')}
          onError={() => setBroken(link.data)}
          className={className}
        />
      ) : (
        <Skeleton className={className} />
      )}
      <figcaption className="mt-1 text-hint text-muted-foreground">
        {label}
        {note && <span className="block">{note}</span>}
      </figcaption>
    </figure>
  )
}
