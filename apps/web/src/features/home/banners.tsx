import { type Banner, bannerCouponsQuery, bannersQuery, bannerState, type Coupon, couponState, type Section, type StoreSummary } from '@laffa/api'
import { BannerSlide } from '@laffa/ui/components/banner-slide'
import { Carousel } from '@laffa/ui/components/carousel'
import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { imageUrl } from '../../env'
import { isCrafts } from '../browse/use-town-shop'
import { usePlace } from '../place/use-place'
import { CouponSheet } from './coupon-sheet'

type BannersProps = { stores: readonly StoreSummary[]; sections: readonly Section[]; hasCrafts: boolean; now: number }

const LOOK = 'block rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white'

/** The slides that lead somewhere from this town. */
export function Banners({ stores, sections, hasCrafts, now }: BannersProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { center } = usePlace()
  const { data = [] } = useQuery({ ...bannersQuery(usePublicClient()), staleTime: 60_000 })

  const { data: coupons = [] } = useQuery({
    ...bannerCouponsQuery(usePublicClient()),
    enabled: data.some(({ target }) => target === 'coupon'),
    staleTime: 60_000,
  })
  const [opened, setOpened] = useState<Coupon | null>(null)

  const used = new Set(stores.map(({ sectionId }) => sectionId))
  const slides = data.flatMap((banner) => {
    if (bannerState(banner, now) !== 'running' || (banner.center_id !== null && banner.center_id !== center?.id)) return []
    const picture = <Slide key={banner.id} banner={banner} isArabic={locale === 'ar'} />
    if (banner.target === 'store') {
      const store = stores.find(({ id }) => id === banner.store_id)
      if (!store) return []
      return [
        <Link key={banner.id} to="/stores/$storeId" params={{ storeId: store.id }} className={LOOK}>
          {picture}
        </Link>,
      ]
    }
    if (banner.target === 'coupon') {
      const coupon = coupons.find(({ id }) => id === banner.coupon_id)
      if (!coupon || couponState(coupon, now) !== 'running') return []
      if (coupon.center_id !== null && coupon.center_id !== center?.id) return []
      if (coupon.section_id !== null && !used.has(coupon.section_id)) return []
      return [
        <button key={banner.id} type="button" onClick={() => setOpened(coupon)} className={`${LOOK} w-full text-start`}>
          {picture}
        </button>,
      ]
    }
    const section = banner.target === 'section' && sections.find((one) => one.id === banner.section_id && (isCrafts(one) ? hasCrafts : used.has(one.id)))
    if (!section) return []
    return [
      <Link key={banner.id} {...(isCrafts(section) ? { to: '/services' } : { to: '/sections/$slug', params: { slug: section.slug } })} className={LOOK}>
        {picture}
      </Link>,
    ]
  })

  if (slides.length === 0) return null
  return (
    <>
      <Carousel
        label={t('browse.slides')}
        slideLabel={(index) => t('browse.slide', { index, count: slides.length })}
        previousLabel={t('browse.previous')}
        nextLabel={t('browse.next')}
      >
        {slides}
      </Carousel>
      {opened && <CouponSheet coupon={opened} now={now} onClose={() => setOpened(null)} />}
    </>
  )
}

function Slide({ banner, isArabic }: { banner: Banner; isArabic: boolean }) {
  return (
    <BannerSlide
      size="lg"
      color={banner.color}
      icon={banner.icon}
      imageUrl={banner.image_path && imageUrl(banner.image_path)}
      title={isArabic ? banner.title_ar : banner.title_en}
      subtitle={isArabic ? banner.subtitle_ar : banner.subtitle_en}
      badge={isArabic ? banner.badge_ar : banner.badge_en}
      button={isArabic ? banner.button_ar : banner.button_en}
    />
  )
}
