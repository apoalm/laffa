import { myRewardsQuery } from '@laffa/api'
import { formatMonth, formatNumber, formatPrice, monthOf, type MyReward, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { Share2 } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { useShareInvite } from '../account/use-share-invite'

function Progress({ labelledBy, done, all }: { labelledBy: string; done: number; all: number }) {
  return (
    <div
      role="progressbar"
      aria-labelledby={labelledBy}
      aria-valuenow={done}
      aria-valuemin={0}
      aria-valuemax={all}
      className="my-2 h-2 overflow-hidden rounded-full bg-navy-100"
    >
      <div className="h-full rounded-full bg-orange-500" style={{ width: `${(done / all) * 100}%` }} />
    </div>
  )
}

/** `now` tells which month it is. */
function RewardLine({ reward, now }: { reward: MyReward; now: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const titleId = useId()
  const { kind, ordersCount: count, minOrderCents, monthlyLimit, done, isReached } = reward
  const min = minOrderCents > 0 && formatPrice(minOrderCents, locale)
  const month = formatMonth(`${monthOf(new Date(now).toISOString())}-01`, now, locale)
  const title = kind === 'referral' ? t('rewards.invite') : kind === 'lifetime_orders' ? t('rewards.lifetime', { count }) : t('rewards.monthly', { count, month })
  const hints = isReached
    ? [t(kind === 'referral' ? 'rewards.inviteReached' : 'rewards.reached')]
    : kind === 'referral'
      ? [min ? t('rewards.inviteHint', { min }) : t('rewards.inviteHintAny'), monthlyLimit !== null && t('rewards.inviteLimit', { count: monthlyLimit })]
      : [t('rewards.progress', { done: formatNumber(done, locale), left: formatNumber(count - done, locale) }), min && t('rewards.min', { min })]
  return (
    <li className="py-3 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id={titleId} className="min-w-0 text-option font-extrabold">{title}</h3>
        <p className="shrink-0 text-option font-extrabold text-success">{formatPrice(reward.rewardCents, locale)}</p>
      </div>
      {kind !== 'referral' && <Progress labelledBy={titleId} done={done} all={count} />}
      <p className="text-hint text-muted-foreground">{hints.filter(Boolean).join(' ')}</p>
    </li>
  )
}

/** What Laffa gives for more orders and for new customers. It is not there while no rule runs. */
export function RewardsCard({ profile }: { profile: Pick<SessionProfile, 'id' | 'inviteCode'> }) {
  const { t } = useTranslation()
  const titleId = useId()
  const { share } = useShareInvite(profile.inviteCode)
  const { data: rewards, dataUpdatedAt, error, isFetching, refetch } = useQuery(myRewardsQuery(useSupabase(), profile.id))
  if (!rewards) return error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading rows={1} />
  if (rewards.length === 0) return null
  return (
    <section aria-labelledby={titleId} className="rounded-xl bg-card p-4 shadow-sm">
      <h2 id={titleId} className="text-title font-extrabold">{t('rewards.title')}</h2>
      <ul className="divide-y divide-sand-200">
        {rewards.map((reward) => (
          <RewardLine key={reward.ruleId} reward={reward} now={dataUpdatedAt} />
        ))}
      </ul>
      {rewards.some(({ kind }) => kind === 'referral') && (
        <Button type="button" variant="secondary" block onClick={() => void share()} className="mt-4">
          <Share2 aria-hidden />
          {t('profile.share')}
        </Button>
      )}
    </section>
  )
}
