import { joinList } from '@laffa/shared'
import { Badge } from '@laffa/ui/components/badge'
import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Camera, Info, ShieldCheck } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import type { Prescription } from './use-prescription'

type PrescriptionCardProps = {
  prescription: Prescription
  /** The names of the items that need it. */
  items: readonly string[]
  /** An upload needs an account. */
  isGuest: boolean
}

/** The photo that the pharmacy has to see before it hands out some of the items. */
export function PrescriptionCard({ prescription, items, isGuest }: PrescriptionCardProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { box, upload, storedUrl, isMissing, isDeleted } = prescription
  const isThere = upload.status === 'running' || upload.status === 'done'
  const isLost = isDeleted && upload.status === 'empty'
  return (
    <section ref={box} aria-labelledby={titleId} className="flex flex-col gap-3 rounded-2xl bg-card p-4 shadow-sm">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={titleId} className="text-title font-extrabold">
            {t('cart.rx.title')}
          </h2>
          <Badge variant="rx">{t('cart.rx.required')}</Badge>
        </div>
        <p className="text-hint text-muted-foreground wrap-anywhere">
          {/* A name may be in another direction than the sentence. */}
          {t('cart.rx.why', { items: joinList(locale, items.map((name) => `\u2068${name}\u2069`)) })}
        </p>
      </div>
      {isGuest ? (
        <p className="flex items-start gap-2.5 rounded-xl bg-background px-3.5 py-2.5 text-small">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t('cart.rx.guest')}
        </p>
      ) : (
        <>
          <div role={isMissing || isLost ? 'alert' : undefined}>
            <UploadPhotoField
              label={t(isThere ? 'cart.rx.photo' : isLost ? 'cart.rx.againTitle' : 'cart.rx.add')}
              hint={t('cart.rx.hint')}
              icon={Camera}
              upload={upload}
              storedUrl={storedUrl}
              error={isLost ? t('cart.rx.againBody') : isMissing ? t('errors.prescription_required') : undefined}
            />
          </div>
          <p className="flex items-start gap-2 text-hint text-teal-700">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
            {t('cart.rx.private')}
          </p>
        </>
      )}
    </section>
  )
}
