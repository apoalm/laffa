import type { Center, TownTrade } from '@laffa/api'
import { bookableDays, type DayPeriod, openPeriods, serviceRequestSchema, type SessionProfile } from '@laffa/shared'
import { useEffect, useState } from 'react'

import { usePhotos } from '../../lib/use-photos'
import { useCheckout } from '../cart/use-checkout'
import { useNow } from '../shell/use-now'
import { EMPTY_SERVICE, serviceDraft, type ServiceText } from './service-draft'
import type { Step } from './use-request'

const STEP_OF: Record<string, Step> = { tradeId: 1, description: 2, photos: 2, addressId: 2, timing: 3, day: 3, period: 3 }

type Options = { customer: SessionProfile | null; center: Center; trades: readonly TownTrade[]; tradeId: number | null }

/** What was asked for so far. It lives above the steps, so going back and forth loses nothing. */
export function useServiceForm({ customer, center, trades, tradeId }: Options) {
  const now = useNow()
  const userId = customer?.id ?? null
  const [draft] = useState(() => serviceDraft.read(userId) ?? EMPTY_SERVICE)
  const [text, setText] = useState<Pick<ServiceText, 'description' | 'timing' | 'day' | 'period'>>(draft)
  const photos = usePhotos('service_photo', draft.photos)
  const checkout = useCheckout({ centerId: center.id, firstChoice: draft.address })
  const { address, choice, addresses } = checkout
  const { description, timing } = text

  const paths = photos.paths.join('\n')
  useEffect(() => {
    serviceDraft.save(userId, { description, timing, day: text.day, period: text.period, photos: paths ? paths.split('\n') : [], address: choice })
  }, [userId, description, timing, text.day, text.period, paths, choice])

  // A time that has begun is no choice any more, also while the page is open.
  const days = bookableDays(now)
  const day = text.day !== null && days.includes(text.day) ? text.day : null
  const periods = day === null ? [] : openPeriods(day, now)
  const period = text.period !== null && periods.includes(text.period) ? text.period : null
  const isTimeOver = timing === 'scheduled' && ((text.day !== null && day === null) || (text.period !== null && period === null && day !== null))

  const trade = trades.find(({ id }) => id === tradeId) ?? null
  const parsed = serviceRequestSchema.safeParse({
    tradeId: trade?.id ?? null, description, photos: photos.paths, addressId: address?.id ?? null, timing, day, period,
  })
  const issues = parsed.success ? [] : parsed.error.issues.map(({ path, message }) => ({ field: String(path[0]), message }))
  const firstIssue = issues.reduce<Step>((first, { field }) => Math.min(first, STEP_OF[field] ?? 1) as Step, 4)
  // A photo on its way, or one that failed, is not in the request yet. Nobody finds that out later.
  const missing = photos.isUploading || photos.hasFailed ? (Math.min(firstIssue, 2) as Step) : firstIssue

  return {
    customer,
    center,
    trades,
    trade,
    /** It is in the link, and nobody here offers it, or not any more. */
    isTradeGone: tradeId !== null && trade === null,
    text: { description, timing, day, period },
    change: (next: Partial<typeof text>) => setText((old) => ({ ...old, ...next })),
    /** The part of the day goes along to another day, unless that has begun there. */
    changeDay: (next: string) => setText((old) => ({ ...old, day: next, period: old.period !== null && openPeriods(next, now).includes(old.period) ? old.period : null })),
    changePeriod: (next: DayPeriod) => setText((old) => ({ ...old, period: next })),
    photos,
    checkout,
    now,
    days,
    periods,
    isTimeOver,
    /** The first step where something is missing. Only a customer has photos and an address. */
    missing: customer ? missing : (Math.min(missing, 2) as Step),
    /** The addresses are not there yet, so nobody knows whether one is missing. */
    isUnclear: customer !== null && addresses.isPending,
    /** What is wrong with a field, as a code. */
    problemOf: (field: string) => issues.find((issue) => issue.field === field)?.message,
    request: parsed.success ? parsed.data : null,
  }
}

export type ServiceForm = ReturnType<typeof useServiceForm>
