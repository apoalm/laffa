import { type Partner, partnerQuery, type PartnerTab, platformSettingsQuery } from '@laffa/api'
import { AppError, formatDate, formatDateTime, formatPhone, joinList, monthsAfter, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Notice } from '@laffa/ui/components/notice'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Phone } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LoadFailed } from '../../../components/load-failed'
import { Loading } from '../../../components/loading'
import { useIsWide } from '../../../lib/use-is-wide'
import { Detail, DetailPart, Facts } from '../shell/detail'
import { PrivatePhoto } from './private-photo'
import { RejectSheet } from './reject-sheet'
import { RoleBadge, RoleIcon } from './role'
import { isOutdated, useReview } from './use-review'

/** The ID card is wider than a face. */
const CARD = 'h-26 lg:h-36'
const FACE = 'h-40 object-contain lg:h-36'

function Photos({ photos, isPublic }: { photos: NonNullable<Partner['photos']>; isPublic: boolean }) {
  const { t } = useTranslation()
  return (
    <DetailPart>
      <div className="grid grid-cols-2 gap-3 max-lg:[&>:last-child]:col-span-2 lg:grid-cols-[1.6fr_1.6fr_1fr]">
        <PrivatePhoto path={photos.front} label={t('admin.partners.photoFront')} className={CARD} />
        <PrivatePhoto path={photos.back} label={t('admin.partners.photoBack')} className={CARD} />
        <PrivatePhoto
          path={photos.selfie}
          label={t('admin.partners.photoSelfie')}
          note={isPublic ? t('admin.partners.selfiePublic') : undefined}
          className={FACE}
        />
      </div>
    </DetailPart>
  )
}

const PhoneLink = ({ phone }: { phone: string }) => (
  <a href={`tel:${phone}`} className="text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
    <bdi dir="ltr">{formatPhone(phone)}</bdi>
  </a>
)

function PartnerFacts({ partner, seenAt }: { partner: Partner; seenAt: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { role, status, name, phone, store, trades, center, governorate, submittedAt } = partner
  const isWide = useIsWide()
  const isNew = status === 'pending' && role !== 'merchant'
  const { data: settings } = useQuery({ ...platformSettingsQuery(useSupabase()), enabled: isNew })
  const freeUntil = isNew && settings && settings.free_months > 0 && monthsAfter(new Date(seenAt).toISOString(), settings.free_months)
  return (
    <DetailPart>
      <Facts
        facts={[
          [t('admin.partners.owner'), store && <bdi>{name}</bdi>],
          // A wide screen has it beside the name.
          [t('admin.partners.phone'), !isWide && phone && <PhoneLink phone={phone} />],
          [t('admin.partners.section'), store && nameIn(locale, store.section)],
          [t('admin.partners.storePhone'), store && <PhoneLink phone={store.phone} />],
          [t('admin.partners.trades'), joinList(locale, trades.map((trade) => nameIn(locale, trade)))],
          [t('admin.partners.center'), center && governorate && joinList(locale, [nameIn(locale, center), nameIn(locale, governorate)])],
          [t('admin.partners.zone'), store && nameIn(locale, store.zone)],
          [t('admin.partners.address'), store && <bdi>{store.address}</bdi>],
          [t('admin.partners.submitted'), formatDateTime(submittedAt, locale)],
          [t('admin.partners.freeIfApproved'), freeUntil && formatDate(freeUntil, locale)],
        ]}
      />
    </DetailPart>
  )
}

function Review({ partner, seenAt, onClose }: { partner: Partner; seenAt: number; onClose(): void }) {
  const { t } = useTranslation()
  const [isRejecting, setIsRejecting] = useState(false)
  const { id, role, status, phone, photos, rejectionReason } = partner
  // Customers and the admin know a store by its name.
  const name = partner.store?.name ?? partner.name
  const review = useReview(partner, name)
  const isWaiting = status === 'pending'
  const isSending = (approve: boolean) => review.isPending && (review.variables.reason === undefined) === approve
  const { error } = review

  return (
    <Detail
      title={<bdi>{name}</bdi>}
      icon={<RoleIcon role={role} />}
      badge={<RoleBadge role={role} />}
      action={
        phone && (
          <a
            href={`tel:${phone}`}
            className="flex h-11 items-center gap-2 rounded-full bg-teal-50 px-4 text-small font-semibold text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Phone aria-hidden className="size-5" />
            <span className="sr-only">{t('admin.partners.call', { name })}</span>
            <bdi dir="ltr">{formatPhone(phone)}</bdi>
          </a>
        )
      }
      onClose={onClose}
      footer={
        isWaiting && (
          <div className="grid grid-cols-2 gap-3">
            <Button loading={isSending(true)} disabled={isSending(false)} onClick={() => review.mutate({})}>
              {t('admin.partners.approve')}
            </Button>
            <Button
              variant="outline"
              disabled={isSending(true)}
              onClick={() => {
                review.reset()
                setIsRejecting(true)
              }}
              className="text-danger"
            >
              {t('admin.partners.reject')}
            </Button>
          </div>
        )
      }
    >
      {status === 'rejected' && rejectionReason && (
        <Notice tone="error" title={t('admin.partners.rejectedBecause')}>
          <bdi>{rejectionReason}</bdi>
        </Notice>
      )}
      {photos && <Photos photos={photos} isPublic={role === 'craftsman'} />}
      <PartnerFacts partner={partner} seenAt={seenAt} />
      <RejectSheet
        key={id}
        role={role}
        open={isRejecting && isWaiting}
        onOpenChange={setIsRejecting}
        pending={isSending(false)}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onReject={(reason) => review.mutate({ reason }, { onError: (failure) => isOutdated(failure) && setIsRejecting(false) })}
      />
    </Detail>
  )
}

/** One partner: what they sent, and what the admin decides. */
export function PartnerReview({ id, tab }: { id: string; tab: PartnerTab }) {
  const navigate = useNavigate()
  const partner = useQuery(partnerQuery(useSupabase(), id))
  const close = () => void navigate({ to: '/admin/partners', search: { tab } })
  if (partner.data) return <Review partner={partner.data} seenAt={partner.dataUpdatedAt} onClose={close} />
  return (
    <Detail onClose={close}>
      {partner.isError ? (
        <LoadFailed error={partner.error} isRetrying={partner.isFetching} onRetry={() => void partner.refetch()} />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
