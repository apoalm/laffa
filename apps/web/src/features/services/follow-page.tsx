import { isServiceOpen, type MyService, serviceActionsQuery } from '@laffa/api'
import { formatPrice, nameIn } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight, MessageSquareWarning } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { BottomBar } from '../../components/bottom-bar'
import { Problem } from '../../components/problem'
import { PushAsk } from '../../components/push-ask'
import { useAddressText } from '../address/address-text'
import { ComplaintCard } from '../feedback/complaint-card'
import { ComplaintDialog, ComplaintPage } from '../feedback/complaint-page'
import { useComplaint } from '../feedback/use-complaint'
import { useReporting } from '../feedback/use-reporting'
import { LiveBadge } from '../orders/live-badge'
import type { OrderParts } from '../orders/order-page'
import { SupportLink, useSupportPhone } from '../orders/support-link'
import { useLiveOrders } from '../orders/use-live-orders'
import { findPlace } from '../place/place'
import { usePlace } from '../place/use-place'
import { ShopShell, TitleBar } from '../shell/shop-shell'
import { useNow } from '../shell/use-now'
import { CraftsmanCard } from './craftsman-card'
import { CraftsmanReviews } from './craftsman-reviews'
import { Questions } from './questions'
import { AgreedPrice, PayCash, QuoteCard } from './quote-card'
import { RequestDetails } from './request-details'
import { ComingBox, hasPassed, ServiceHead } from './service-head'
import { OwnReview, RateCraftsman, useServiceReview } from './service-review'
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

function ProblemLink({ service }: { service: MyService }) {
  const { t } = useTranslation()
  // The dialog of a wide screen stands over the page as it is.
  const isWide = useIsWide()
  return (
    <Button asChild variant="outline" block>
      <Link to="/orders/$orderId/problem" params={{ orderId: service.id }} state={{ isPartOpenedHere: true }} resetScroll={!isWide}>
        <MessageSquareWarning aria-hidden />
        {t('complaint.craftAsk')}
      </Link>
    </Button>
  )
}

function ReviewsLink({ service }: { service: MyService }) {
  const { t } = useTranslation()
  return (
    <Link
      to="/orders/$orderId/reviews"
      params={{ orderId: service.id }}
      state={{ isPartOpenedHere: true }}
      className="-my-2 inline-flex min-h-11 items-center gap-1 rounded-lg text-small font-semibold text-purple-700 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {t('service.readReviews')}
      <ChevronRight aria-hidden className="size-4 rtl:-scale-x-100" />
    </Link>
  )
}

/** Where the request stands, for a screen reader. The line stays while its words change, or nobody would hear them. */
function LiveLine({ service, isPassed }: { service: MyService; isPassed: boolean }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { status, craftsman, quote } = service
  const texts = {
    pending: t(isPassed ? 'service.head.passed' : service.wasReleased ? 'service.head.again' : 'service.head.pending'),
    accepted: `${t('service.step.accepted')}: ⁨${craftsman?.name ?? ''}⁩`,
    quoted: `${t('service.quote.title')}: ${formatPrice(quote?.cents ?? 0, locale)}`,
    approved: t('service.step.work'),
    completed: t('service.head.completed'),
    rejected_after_quote: t('service.head.declined'),
    cancelled: t('service.head.cancelled'),
  }
  return (
    <p role="status" className="sr-only">
      {texts[status]}
    </p>
  )
}

/** A request for a craftsman, from the search to the end of the job. */
export function ServicePage({ service, userId, part, onClosePart }: { service: MyService; userId: string } & OrderParts) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const now = useNow()
  const nameOf = useRequestName()
  const whenOf = useServiceWhen()
  const { streetOf } = useAddressText()
  const { towns } = usePlace()
  const supportPhone = useSupportPhone()
  const answer = useAnswer(service)
  const { status, craftsman, quote, address } = service
  const isLive = isServiceOpen(status)
  const isPassed = hasPassed(service, now)
  useLiveOrders(userId, isLive)

  // Whoever had a craftsman may report something for some time, also if there was no job in the end.
  const actions = useQuery({ ...serviceActionsQuery(useSupabase(), service.id), enabled: !isLive })
  const canComplain = !isLive && (actions.data?.canComplain ?? (actions.isError ? false : undefined))
  // Both stay here while another part of the page is open.
  const review = useServiceReview(service.id)
  const complaint = useComplaint('service', service.id)
  const isFormOpen = useReporting({ complaint, canComplain, isReporting: part === 'problem', onClose: onClosePart })
  const hasNoReviews = part === 'reviews' && !craftsman
  useEffect(() => {
    if (hasNoReviews) onClosePart()
    // Only when it becomes true, as above.
  }, [hasNoReviews])
  if (part === 'reviews' && craftsman) return <CraftsmanReviews service={service} craftsman={craftsman} onClose={onClosePart} />
  if (isFormOpen && !isWide) return <ComplaintPage complaint={complaint} onClose={onClosePart} subtitle={nameOf(service)} />

  const isDone = status === 'completed'
  // It has been read by whoever rated the job.
  const hasHead = isDone ? !service.review : status !== 'accepted' && status !== 'quoted' && status !== 'approved'
  // Somebody whose price was turned down, or who was sent away, is nobody to show any more.
  const who = craftsman && status !== 'rejected_after_quote' && status !== 'cancelled' && (
    <CraftsmanCard service={service} craftsman={craftsman}>
      {craftsman.ratingCount > 0 && <ReviewsLink service={service} />}
    </CraftsmanCard>
  )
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
  function buttonsNow(): ReactNode {
    switch (status) {
      case 'pending':
      case 'accepted':
        return (
          <>
            {isPassed && <AnotherLink service={service} />}
            <Button type="button" variant="ghost" block onClick={() => answer.ask('cancel')} className="text-danger">
              {t('service.cancel')}
            </Button>
          </>
        )
      case 'quoted':
        // On a wide screen they stand under the price.
        return !isWide && answers
      case 'rejected_after_quote':
        return (
          <>
            <AnotherLink service={service} />
            {canComplain && <ProblemLink service={service} />}
          </>
        )
      case 'cancelled':
        return (
          <>
            <AnotherLink service={service} />
            {canComplain && <ProblemLink service={service} />}
            {!service.isCancelledByMe && <SupportLink variant="ghost" />}
          </>
        )
      case 'completed':
        if (canComplain === undefined) return null
        return canComplain ? <ProblemLink service={service} /> : supportPhone && <SupportLink />
      default:
        return null
    }
  }
  const buttons = buttonsNow()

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
        <LiveLine service={service} isPassed={isPassed} />
        {answer.problem && <Problem error={null} text={t(`errors.${answer.problem}`)} />}
        {hasHead && <ServiceHead service={service} now={now} />}
        {status === 'pending' && !isPassed && <PushAsk about="craft" />}
        {isDone && quote && <PayCash cents={quote.cents} />}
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
        {isDone && craftsman && !service.review && actions.data?.canReview && <RateCraftsman name={craftsman.name} review={review} />}
        {isDone && craftsman && service.review && <OwnReview name={craftsman.name} review={service.review} />}
        {service.complaints.map((one) => (
          <ComplaintCard key={one.id} about="service" complaint={one} />
        ))}
        {!isDone && status !== 'cancelled' && !isPassed && <ServiceTimeline service={service} now={now} />}
      </div>
      <div className="contents lg:flex lg:flex-col lg:gap-3">
        {isWide && who}
        <RequestDetails
          description={service.description}
          when={whenOf(service, now)}
          photos={service.photos}
          place={place}
          agreedCents={isDone ? quote?.cents : null}
        />
        {buttons && <BottomBar className="gap-1.5">{buttons}</BottomBar>}
      </div>
      <Questions service={service} answer={answer} />
      {isFormOpen && <ComplaintDialog complaint={complaint} onClose={onClosePart} />}
    </ShopShell>
  )
}
