import { type Partner, platformSettingsQuery } from '@laffa/api'
import { formatDate, formatDateTime, formatPhone, joinList, monthsAfter, nameIn } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Detail, DetailPart, Facts } from '../../dashboard/detail'
import { PrivatePhoto, PublicPhoto } from '../../../components/photo'
import { RoleBadge, RoleIcon } from './role'

/** Customers and admins know a store by its name. */
export const partnerName = ({ store, name }: Partner) => store?.name ?? name

/** Approved once, so what is left to decide is the terms. */
export const isApproved = ({ status }: Partner) => status === 'active' || status === 'suspended'

type PartnerDetailProps = { partner: Partner; footer?: ReactNode; onClose(): void; children: ReactNode }

/** The frame around everything about one partner. */
export function PartnerDetail({ partner, footer, onClose, children }: PartnerDetailProps) {
  const { t } = useTranslation()
  const { role, phone } = partner
  const name = partnerName(partner)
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
      footer={footer}
      onClose={onClose}
    >
      {children}
    </Detail>
  )
}

/** The ID card is wider than a face. */
const CARD = 'h-26 lg:h-36'
const FACE = 'h-40 object-contain lg:h-36'

/** A merchant has none. */
export function PartnerPhotos({ partner: { photos, publicPhoto } }: { partner: Partner }) {
  const { t } = useTranslation()
  if (!photos) return null
  return (
    <DetailPart>
      <div className="grid grid-cols-2 gap-3 max-lg:[&>:last-child]:col-span-2 lg:grid-cols-[1.6fr_1.6fr_1fr]">
        <PrivatePhoto path={photos.front} label={t('admin.partners.photoFront')} className={CARD} />
        <PrivatePhoto path={photos.back} label={t('admin.partners.photoBack')} className={CARD} />
        {/* The two copies of a craftsman could differ, and this is the one that customers will see. */}
        {publicPhoto ? (
          <PublicPhoto
            path={publicPhoto}
            label={t('admin.partners.photoSelfie')}
            note={t('admin.partners.selfiePublic')}
            className={FACE}
          />
        ) : (
          <PrivatePhoto path={photos.selfie} label={t('admin.partners.photoSelfie')} className={FACE} />
        )}
      </div>
    </DetailPart>
  )
}

const PhoneLink = ({ phone }: { phone: string }) => (
  <a href={`tel:${phone}`} className="text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
    <bdi dir="ltr">{formatPhone(phone)}</bdi>
  </a>
)

/** What the partner sent. `seenAt` is when it was read. */
export function PartnerFacts({ partner, seenAt }: { partner: Partner; seenAt: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const { role, status, name, phone, store, trades, center, governorate, submittedAt } = partner
  // The terms have fields for the place.
  const hasTerms = isApproved(partner)
  const isNew = status === 'pending' && role !== 'merchant'
  const { data: settings } = useQuery({ ...platformSettingsQuery(useSupabase()), enabled: isNew })
  const freeUntil = isNew && settings && settings.free_months > 0 && monthsAfter(new Date(seenAt).toISOString(), settings.free_months)
  return (
    <Facts
      facts={[
        [t('admin.partners.owner'), store && <bdi>{name}</bdi>],
        // A wide screen has it beside the name.
        [t('admin.partners.phone'), !isWide && phone && <PhoneLink phone={phone} />],
        [t('admin.partners.section'), store && nameIn(locale, store.section)],
        [t('admin.partners.storePhone'), store && <PhoneLink phone={store.phone} />],
        [t('admin.partners.trades'), !hasTerms && joinList(locale, trades.map((trade) => nameIn(locale, trade)))],
        [
          t('admin.partners.center'),
          !hasTerms && center && governorate && joinList(locale, [nameIn(locale, center), nameIn(locale, governorate)]),
        ],
        [t('admin.partners.zone'), !hasTerms && store && nameIn(locale, store.zone)],
        [t('admin.partners.address'), store && <bdi>{store.address}</bdi>],
        [t('admin.partners.submitted'), !hasTerms && formatDateTime(submittedAt, locale)],
        [t('admin.partners.freeIfApproved'), freeUntil && formatDate(freeUntil, locale)],
      ]}
    />
  )
}
