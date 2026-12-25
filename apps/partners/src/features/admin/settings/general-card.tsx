import { zodResolver } from '@hookform/resolvers/zod'
import { type PublicSettings, publicSettingsQuery, saveGeneralSettings } from '@laffa/api'
import { generalSettingsSchema, type Locale } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { Labelled } from '../../dashboard/form-parts'
import { useChange } from '../../dashboard/use-change'
import { SettingsCard } from './settings-card'

type Columns = z.output<typeof generalSettingsSchema>

// Each language is offered in its own name, so these are not translated.
const LANGUAGES: readonly { value: Locale; label: string }[] = [
  { value: 'ar', label: 'العربي' },
  { value: 'en', label: 'English' },
]

export function GeneralCard({ settings }: { settings: PublicSettings }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { control, register, handleSubmit, formState } = useForm<z.input<typeof generalSettingsSchema>, unknown, Columns>({
    resolver: zodResolver(generalSettingsSchema),
    defaultValues: { defaultLocale: settings.defaultLocale, supportPhone: settings.supportPhone ?? '' },
  })
  const { field: locale } = useController({ name: 'defaultLocale', control })
  const change = useChange(publicSettingsQuery(client).queryKey, (columns: Columns) => saveGeneralSettings(client, columns))
  const submit = handleSubmit((columns) => change.mutate(columns, { onSuccess: () => toast.success(t('common.saved')) }))
  return (
    <SettingsCard
      title={t('admin.settings.general.title')}
      hint={t('admin.settings.general.hint')}
      pending={change.isPending}
      onSubmit={(event) => void submit(event)}
    >
      <Labelled label={t('admin.settings.general.locale')}>
        <ChoiceRow
          look="segmented"
          label={t('admin.settings.general.locale')}
          value={locale.value}
          options={LANGUAGES}
          onChange={locale.onChange}
        />
      </Labelled>
      <Field
        label={t('admin.settings.general.support')}
        hint={t('admin.settings.general.supportHint')}
        error={fieldError(formState.errors.supportPhone)}
      >
        <Input dir="ltr" type="tel" autoComplete="off" className="rtl:text-end" {...register('supportPhone')} />
      </Field>
    </SettingsCard>
  )
}
