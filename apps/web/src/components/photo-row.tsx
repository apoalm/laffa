import { signedMediaQuery } from '@laffa/api'
import { FieldError } from '@laffa/ui/components/field-error'
import { PhotoTile } from '@laffa/ui/components/photo-tile'
import { canRetry } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { Photos } from '../lib/use-photos'

function Tile({ upload, path, name, add }: Photos['places'][number] & { name: string; add: string }) {
  const { t } = useTranslation()
  // A photo from before is not on this device any more.
  const isStored = upload.status === 'done' && upload.previewUrl === undefined
  const stored = useQuery({ ...signedMediaQuery(useSupabase(), path ?? ''), enabled: isStored && path !== null })
  return (
    <PhotoTile
      state={{ status: upload.status, previewUrl: upload.previewUrl ?? (isStored ? stored.data : undefined), canRetry: canRetry(upload) }}
      onPick={upload.pick}
      onRetry={upload.retry}
      onRemove={upload.remove}
      texts={{ add, running: t('upload.running'), done: t('upload.done'), failed: t('upload.failed'), remove: t('upload.remove', { name }) }}
    />
  )
}

/** What went wrong with a photo, under all of them. */
export function PhotoErrors({ places }: Pick<Photos, 'places'>) {
  const { t } = useTranslation()
  const id = useId()
  return places.map(
    ({ upload }, place) =>
      upload.status === 'failed' && (
        <FieldError key={place} id={`${id}-${place}`}>
          {upload.error && upload.error !== 'network' ? t(`errors.${upload.error}`) : t('upload.failed')}
        </FieldError>
      ),
  )
}

type PhotoTilesProps = Pick<Photos, 'places'> & { /** Of one photo, before its number. */ name: string; /** What the free place is for. */ add: string }

/** The photos of a form, with one free place at a time. */
export function PhotoTiles({ places, name, add }: PhotoTilesProps) {
  const free = places.findIndex(({ upload }) => upload.status === 'empty')
  return (
    <div className="flex gap-4 pt-1">
      {places.map((one, place) => (one.upload.status !== 'empty' || place === free) && <Tile key={place} {...one} name={`${name} ${place + 1}`} add={add} />)}
    </div>
  )
}
