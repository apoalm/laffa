import { Badge } from '@laffa/ui/components/badge'
import { Card } from '@laffa/ui/components/card'
import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { Camera, ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { PhotoErrors, PhotoTiles } from '../../components/photo-row'
import type { Photos } from '../../lib/use-photos'

export function PhotosCard({ places }: Photos) {
  const { t } = useTranslation()
  const titleId = useId()
  const [first] = places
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
          <PhotoTiles places={places} name={t('cart.rx.photo')} add={t('cart.rx.add')} />
        )}
        <PhotoErrors places={places} />
        <p className="flex items-start gap-2 text-hint text-teal-700">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          {t('cart.rx.private')}
        </p>
      </Card>
    </section>
  )
}
