import { zodResolver } from '@hookform/resolvers/zod'
import type { PlatformSettings } from '@laffa/api'
import { afterSettingsSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { SettingsCard } from './settings-card'
import { useSaveCard } from './use-save-card'

const FIELDS = [
  { name: 'complaint', unit: 'hour' },
  { name: 'review', unit: 'day' },
  { name: 'failed', unit: 'order' },
] as const

export function AfterCard({ settings }: { settings: PlatformSettings }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { save, isPending } = useSaveCard()
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof afterSettingsSchema>,
    unknown,
    z.output<typeof afterSettingsSchema>
  >({
    resolver: zodResolver(afterSettingsSchema),
    defaultValues: {
      complaint: String(settings.complaint_hours),
      review: String(settings.review_days),
      failed: String(settings.failed_orders_alert),
    },
  })
  const submit = handleSubmit(save)
  return (
    <SettingsCard
      title={t('admin.settings.after.title')}
      hint={t('admin.settings.after.hint')}
      pending={isPending}
      onSubmit={(event) => void submit(event)}
    >
      {FIELDS.map(({ name, unit }) => (
        <Field key={name} label={t(`admin.settings.after.${name}`)} error={fieldError(formState.errors[name])}>
          <UnitInput unit={t(`admin.settings.units.${unit}`)} inputMode="numeric" {...register(name)} />
        </Field>
      ))}
    </SettingsCard>
  )
}
