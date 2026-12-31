import { isServiceOpen, type MyService } from '@laffa/api'
import { nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { useAddressText } from '../address/address-text'
import { LiveBadge } from '../orders/live-badge'
import { SupportLink } from '../orders/support-link'
import { useLiveOrders } from '../orders/use-live-orders'
import { findPlace } from '../place/place'
import { usePlace } from '../place/use-place'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { CraftsmanCard } from './craftsman-card'
import { Questions } from './questions'
import { AgreedPrice, PayCash, QuoteCard } from './quote-card'
import { RequestDetails } from './request-details'
import { ComingBox, ServiceHead } from './service-head'
import { useRequestName, useServiceWhen } from './service-text'
import { ServiceTimeline } from './service-timeline'
import { useAnswer } from './use-answer'

function AnotherLink({ service }: { service: MyService }) {
  const { t } = useTranslation()
  return (
    <Button asChild block>
      <Link to="/services" search={{ trade: service.tradeId }}>
        {t('service.another')}
      </Link>
    </Button>
  )
}

/** A request for a craftsman, from the search to the end of the job. */
export function ServicePage({ service, userId }: { service: MyService; userId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const now = useNow()
  const nameOf = useRequestName()
  const whenOf = useServiceWhen()
  const { streetOf } = useAddressText()
  const { towns } = usePlace()
  const answer = useAnswer(service)
  const { status, craftsman, quote, address } = service
  const isLive = isServiceOpen(status)
  useLiveOrders(userId, isLive)

  const hasHead = !['accepted', 'quoted', 'approved'].includes(status)
  // Somebody whose price was turned down, or who was sent away, is nobody to show any more.
  const who = craftsman && status !== 'rejected_after_quote' && status !== 'cancelled' && <CraftsmanCard service={service} craftsman={craftsman} />
  const { center } = findPlace(towns.data, { centerId: service.centerId, zoneId: null })
  const place = address && { name: [center && nameIn(locale, center), nameIn(locale, service.zone)].filter(Boolean).join(' · '), street: streetOf(address) }

  const answers = (
    <>
      <Button type="button" block onClick={() => answer.ask('yes')}>
        {t('service.quote.yes')}
      </Button>
      <Button type="button" variant="outline" block onClick={() => answer.ask('no')}>
        {t('service.quote.no')}
      </Button>
    </>
  )
  function actions(): ReactNode {
    switch (status) {
      case 'pending':
      case 'accepted':
        return (
          <Button type="button" variant="ghost" block onClick={() => answer.ask('cancel')} className="text-danger">
            {t('service.cancel')}
          </Button>
        )
      case 'quoted':
        // On a wide screen they stand under the price.
        return !isWide && answers
      case 'rejected_after_quote':
        return <AnotherLink service={service} />
      case 'cancelled':
        return (
          <>
            <AnotherLink service={service} />
            {!service.isCancelledByMe && <SupportLink variant="ghost" />}
          </>
        )
      default:
        return null
    }
  }
  const buttons = actions()

  return (
    <ShopShell
      header={
        <TitleBar
          hasBack
          backTo="/orders"
          title={nameOf(service)}
          subtitle={<span className="max-lg:text-purple-700">{whenOf(service, now)}</span>}
          end={isLive && <LiveBadge />}
        />
      }
      hasNav={false}
      hasCart={false}
      className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:content-start lg:items-start lg:gap-6"
    >
      {/* On a phone everything is one column, with the craftsman above what they say. */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-3">
        {answer.problem && <Problem error={null} text={t(`errors.${answer.problem}`)} />}
        {hasHead && <ServiceHead service={service} now={now} />}
        {status === 'completed' && quote && <PayCash cents={quote.cents} />}
        {!isWide && who}
        {status === 'accepted' && <ComingBox service={service} now={now} />}
        {status === 'quoted' && quote && (
          <>
            <QuoteCard quote={quote} />
            {isWide && <div className="grid grid-cols-2 gap-3">{answers}</div>}
            <p className="text-center text-small text-muted-foreground">{t('service.quote.free')}</p>
          </>
        )}
        {status === 'approved' && quote && <AgreedPrice cents={quote.cents} />}
        {status !== 'completed' && status !== 'cancelled' && <ServiceTimeline service={service} now={now} />}
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        {isWide && who}
        <RequestDetails
          description={service.description}
          when={whenOf(service, now)}
          photos={service.photos}
          place={place}
          agreedCents={status === 'completed' ? quote?.cents : null}
        />
        {buttons && <BottomBar className="gap-1.5">{buttons}</BottomBar>}
      </div>
      <Questions service={service} answer={answer} />
    </ShopShell>
  )
}
