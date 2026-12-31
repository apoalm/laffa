import { zodResolver } from '@hookform/resolvers/zod'
import type { PlatformSettings } from '@laffa/api'
import { formatPercent, moneySettingsSchema, priceText } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { SettingsCard } from './settings-card'
import { useSaveCard } from './use-save-card'

export function MoneyCard({ settings }: { settings: PlatformSettings }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { save, isPending } = useSaveCard()
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof moneySettingsSchema>,
    unknown,
    z.output<typeof moneySettingsSchema>
  >({
    resolver: zodResolver(moneySettingsSchema),
    defaultValues: {
      commission: formatPercent(settings.default_commission_bps),
      driverFee: priceText(settings.driver_fee_cents),
      subscription: settings.subscription_cents === null ? '' : priceText(settings.subscription_cents),
      freeMonths: String(settings.free_months),
    },
  })
  const { errors } = formState
  const submit = handleSubmit(save)
  return (
    <SettingsCard
      title={t('admin.settings.money.title')}
      hint={t('admin.settings.money.hint')}
      pending={isPending}
      onSubmit={(event) => void submit(event)}
    >
      <Field label={t('admin.settings.money.commission')} error={fieldError(errors.commission)}>
        <UnitInput unit="%" {...register('commission')} />
      </Field>
      <Field label={t('admin.settings.money.driverFee')} error={fieldError(errors.driverFee)}>
        <UnitInput unit={t('common.currency')} {...register('driverFee')} />
      </Field>
      <Field label={t('admin.settings.money.subscription')} hint={t('admin.settings.money.subscriptionHint')} error={fieldError(errors.subscription)}>
        <UnitInput unit={t('common.currency')} placeholder={t('admin.settings.money.subscriptionEmpty')} {...register('subscription')} />
      </Field>
      <Field
        label={t('admin.settings.money.freeMonths')}
        hint={t('admin.settings.money.freeMonthsHint')}
        error={fieldError(errors.freeMonths)}
      >
        <UnitInput unit={t('admin.settings.units.month')} inputMode="numeric" {...register('freeMonths')} />
      </Field>
    </SettingsCard>
  )
}
