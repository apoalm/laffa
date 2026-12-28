import { signedMediaQuery } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { Card } from '@laffa/ui/components/card'
import { FieldError } from '@laffa/ui/components/field-error'
import { PhotoTile } from '@laffa/ui/components/photo-tile'
import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { canRetry } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { Camera, ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { Photos } from './use-photos'

function Tile({ upload, path, place }: Photos['places'][number] & { place: number }) {
  const { t } = useTranslation()
  // A photo of an old request is not on this device any more.
  const isStored = upload.status === 'done' && upload.previewUrl === undefined
  const stored = useQuery({ ...signedMediaQuery(useSupabase(), path ?? ''), enabled: isStored && path !== null })
  return (
    <PhotoTile
      state={{ status: upload.status, previewUrl: upload.previewUrl ?? (isStored ? stored.data : undefined), canRetry: canRetry(upload) }}
      onPick={upload.pick}
      onRetry={upload.retry}
      onRemove={upload.remove}
      texts={{
        add: t('cart.rx.add'),
        running: t('upload.running'),
        done: t('upload.done'),
        failed: t('upload.failed'),
        remove: t('upload.remove', { name: `${t('cart.rx.photo')} ${place + 1}` }),
      }}
    />
  )
}

export function PhotosCard({ places }: Photos) {
  const { t } = useTranslation()
  const titleId = useId()
  const errorId = useId()
  const [first] = places
  // One free place at a time.
  const free = places.findIndex(({ upload }) => upload.status === 'empty')
  const isEmpty = places.every(({ upload }) => upload.status === 'empty')
  return (
    <section aria-labelledby={titleId}>
      <Card className="flex flex-col gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={titleId} className="text-title font-extrabold">
              {t('rx.photos')}
            </h2>
            <Badge variant="rx">{t('cart.rx.required')}</Badge>
          </div>
          <p className="text-hint text-muted-foreground">{t('rx.photosHint')}</p>
        </div>
        {isEmpty && first ? (
          <UploadPhotoField label={t('cart.rx.add')} hint={t('rx.addHint')} icon={Camera} upload={first.upload} />
        ) : (
          <div className="flex gap-4 pt-1">
            {places.map((one, place) => (one.upload.status !== 'empty' || place === free) && <Tile key={place} {...one} place={place} />)}
          </div>
        )}
        {places.map(
          ({ upload }, place) =>
            upload.status === 'failed' && (
              <FieldError key={place} id={`${errorId}-${place}`}>
                {upload.error && upload.error !== 'network' ? t(`errors.${upload.error}`) : t('upload.failed')}
              </FieldError>
            ),
        )}
        <p className="flex items-start gap-2 text-hint text-teal-700">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t('cart.rx.private')}
        </p>
      </Card>
    </section>
  )
}
