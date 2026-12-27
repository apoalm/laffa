import { zodResolver } from '@hookform/resolvers/zod'
import { platformSettingsQuery, type RewardRule } from '@laffa/api'
import { cairoDayOf, cairoLastDayOf, formatPrice, priceText, rewardRuleSchema, rewardWorth } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, type UseFormReturn, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

type Fields = z.input<typeof rewardRuleSchema>
export type RuleValues = z.output<typeof rewardRuleSchema>
type RuleForm = UseFormReturn<Fields, unknown, RuleValues>

function valuesOf(rule: RewardRule | undefined, now: number): Fields {
  if (!rule) return { kind: 'monthly_orders', from: cairoDayOf(new Date(now).toISOString()), isActive: true }
  return {
    kind: rule.kind,
    count: String(rule.orders_count),
    reward: priceText(rule.reward_cents),
    min: priceText(rule.min_order_cents),
    limit: rule.monthly_limit === null ? '' : String(rule.monthly_limit),
    from: cairoDayOf(rule.starts_at),
    to: rule.ends_at ? cairoLastDayOf(rule.ends_at) : '',
    isActive: rule.is_active,
  }
}

/** The fields of a rule that is stored, or of a new one. */
export function useRuleForm(rule?: RewardRule): RuleForm {
  const [defaultValues] = useState(() => valuesOf(rule, Date.now()))
  return useForm<Fields, unknown, RuleValues>({
    resolver: zodResolver(rewardRuleSchema),
    defaultValues,
    // Another admin, or another tab, may change the rule. What is typed here stays.
    values: rule && valuesOf(rule, 0),
    resetOptions: { keepDirtyValues: true, keepErrors: true },
  })
}

/** What a rule about orders costs next to what they bring. Nothing until the numbers can be read. */
function CostNote({ form }: { form: RuleForm }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const { data: settings } = useQuery(platformSettingsQuery(useSupabase()))
  const rule = rewardRuleSchema.safeParse(useWatch({ control: form.control })).data
  if (!settings || !rule || rule.kind === 'referral') return null
  const { incomeCents, costCents } = rewardWorth(
    { ordersCount: rule.orders_count, rewardCents: rule.reward_cents, minOrderCents: rule.min_order_cents },
    { commissionBps: settings.default_commission_bps, feeCents: settings.driver_fee_cents },
  )
  const price = (cents: number) => formatPrice(cents, locale)
  return (
    <p className="text-hint text-muted-foreground">
      {t('admin.rewards.costNote', { min: price(rule.min_order_cents), income: price(incomeCents), cost: price(costCents) })}
    </p>
  )
}

/** The numbers of a rule. `hasStart` shows the day on which it begins. */
export function RuleFields({ form, hasStart }: { form: RuleForm; hasStart: boolean }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { register, control, formState: { errors } } = form
  const kind = useWatch({ control, name: 'kind' })
  const currency = t('common.currency')
  return (
    <>
      {/* From the bottom, so the fields stay in line when a title needs two lines. */}
      <div className="grid grid-cols-2 items-end gap-3">
        {kind !== 'referral' && (
          <Field label={t(kind === 'lifetime_orders' ? 'admin.rewards.every' : 'admin.rewards.count')} error={fieldError(errors.count)}>
            <UnitInput unit={t('admin.settings.units.order')} inputMode="numeric" {...register('count')} />
          </Field>
        )}
        <Field label={t('admin.rewards.reward')} error={fieldError(errors.reward)}>
          <UnitInput unit={currency} {...register('reward')} />
        </Field>
        {kind === 'referral' && (
          <Field label={t('admin.rewards.limit')} error={fieldError(errors.limit)}>
            <UnitInput unit={t('admin.rewards.inviteUnit')} inputMode="numeric" placeholder={t('admin.coupons.noLimit')} {...register('limit')} />
          </Field>
        )}
        <Field label={t('admin.rewards.min')} error={fieldError(errors.min)}>
          <UnitInput unit={currency} {...register('min')} />
        </Field>
        {hasStart && (
          <Field label={t('admin.rewards.from')} error={fieldError(errors.from)}>
            <Input type="date" dir="ltr" className="max-lg:px-3" {...register('from')} />
          </Field>
        )}
        <Field label={t('admin.rewards.to')} optionalLabel={t('common.optional')} error={fieldError(errors.to)}>
          <Input type="date" dir="ltr" className="max-lg:px-3" {...register('to')} />
        </Field>
      </div>
      <CostNote form={form} />
    </>
  )
}
