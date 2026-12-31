import { signedMediaQuery } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { Skeleton } from '@laffa/ui/components/skeleton'
import { ZoomPhoto } from '@laffa/ui/components/zoom-photo'
import { cn } from '@laffa/ui/lib/utils'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../env'

type PhotoProps = {
  path: string
  label: string
  note?: string
  /** In the place of the label under the photo, where a title says it already. Null shows nothing there. */
  caption?: string | null
  /** For the button that opens it, if the label alone would not do. */
  openLabel?: string
  /** The height, and how the photo fills it. */
  className: string
}

type FrameProps = Omit<PhotoProps, 'path'> & {
  /** Missing while the link loads. */
  src: string | undefined
  isFailed: boolean
  isRetrying: boolean
  onRetry(): void
  onError(): void
}

function PhotoFrame({ label, note, caption = label, openLabel, className, src, isFailed, isRetrying, onRetry, onError }: FrameProps) {
  const { t } = useTranslation()
  return (
    <figure className="min-w-0">
      {isFailed ? (
        <Button
          variant="ghost"
          loading={isRetrying}
          onClick={onRetry}
          className={cn('w-full rounded-lg bg-navy-50 px-3 text-small whitespace-normal', className)}
        >
          {t('admin.partners.photoFailed')}
        </Button>
      ) : src ? (
        <ZoomPhoto
          label={label}
          src={src}
          openLabel={openLabel ?? t('upload.open', { name: label })}
          closeLabel={t('common.close')}
          onError={onError}
          className={className}
        />
      ) : (
        <Skeleton className={className} />
      )}
      {caption !== null && (
        <figcaption className="mt-1 text-hint text-muted-foreground">
          {caption}
          {note && <span className="block">{note}</span>}
        </figcaption>
      )}
    </figure>
  )
}

/** A photo that only admins and its owner see, through a link that works for a few minutes. */
export function PrivatePhoto({ path, ...props }: PhotoProps) {
  const link = useQuery(signedMediaQuery(useSupabase(), path))
  /** The link that did not show a photo. */
  const [broken, setBroken] = useState<string>()
  const retry = async () => {
    await link.refetch()
    setBroken(undefined)
  }
  return (
    <PhotoFrame
      {...props}
      src={link.data}
      isFailed={link.isError || (link.data !== undefined && link.data === broken)}
      isRetrying={link.isFetching}
      onRetry={() => void retry()}
      onError={() => setBroken(link.data)}
    />
  )
}

/** A photo that everybody may see. */
export function PublicPhoto({ path, ...props }: PhotoProps) {
  const [isBroken, setIsBroken] = useState(false)
  return (
    <PhotoFrame
      {...props}
      src={imageUrl(path)}
      isFailed={isBroken}
      isRetrying={false}
      onRetry={() => setIsBroken(false)}
      onError={() => setIsBroken(true)}
    />
  )
}
