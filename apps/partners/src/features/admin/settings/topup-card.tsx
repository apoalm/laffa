import { zodResolver } from '@hookform/resolvers/zod'
import type { PlatformSettings } from '@laffa/api'
import { topupSettingsSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { SettingsCard } from './settings-card'
import { useSaveCard } from './use-save-card'

/** Where partners send money. */
export function TopupCard({ settings }: { settings: PlatformSettings }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const { save, isPending } = useSaveCard()
  const { register, handleSubmit, formState } = useForm<z.input<typeof topupSettingsSchema>, unknown, z.output<typeof topupSettingsSchema>>({
    resolver: zodResolver(topupSettingsSchema),
    defaultValues: { instapay: settings.instapay_address ?? '', vodafone: settings.vodafone_cash_number ?? '' },
  })
  const { errors } = formState
  const submit = handleSubmit(save)
  return (
    <SettingsCard
      title={t('admin.settings.topup.title')}
      hint={t('admin.settings.topup.hint')}
      pending={isPending}
      onSubmit={(event) => void submit(event)}
    >
      <Field label={t('admin.settings.topup.instapay')} error={fieldError(errors.instapay)}>
        <Input dir="ltr" autoComplete="off" className="rtl:text-end" {...register('instapay')} />
      </Field>
      <Field label={t('admin.settings.topup.vodafone')} error={fieldError(errors.vodafone)}>
        <Input dir="ltr" type="tel" autoComplete="off" className="rtl:text-end" {...register('vodafone')} />
      </Field>
    </SettingsCard>
  )
}
