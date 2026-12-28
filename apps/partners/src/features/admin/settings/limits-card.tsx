import { zodResolver } from '@hookform/resolvers/zod'
import type { PlatformSettings } from '@laffa/api'
import { limitsSettingsSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { SettingsCard } from './settings-card'
import { useSaveCard } from './use-save-card'

export function LimitsCard({ settings }: { settings: PlatformSettings }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { save, isPending } = useSaveCard()
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof limitsSettingsSchema>,
    unknown,
    z.output<typeof limitsSettingsSchema>
  >({
    resolver: zodResolver(limitsSettingsSchema),
    defaultValues: {
      merchant: String(settings.merchant_response_minutes),
      driver: String(settings.driver_accept_minutes),
      craftsman: String(settings.craftsman_accept_minutes),
      quote: String(settings.quote_minutes),
    },
  })
  const submit = handleSubmit(save)
  return (
    <SettingsCard
      title={t('admin.settings.limits.title')}
      hint={t('admin.settings.limits.hint')}
      pending={isPending}
      onSubmit={(event) => void submit(event)}
    >
      {(['merchant', 'driver', 'craftsman'] as const).map((name) => (
        <Field key={name} label={t(`admin.settings.limits.${name}`)} error={fieldError(formState.errors[name])}>
          <UnitInput unit={t('admin.settings.units.minute')} inputMode="numeric" {...register(name)} />
        </Field>
      ))}
      <Field label={t('admin.settings.limits.quote')} hint={t('admin.settings.limits.quoteHint')} error={fieldError(formState.errors.quote)}>
        <UnitInput unit={t('admin.settings.units.minute')} inputMode="numeric" {...register('quote')} />
      </Field>
    </SettingsCard>
  )
}
