import { zodResolver } from '@hookform/resolvers/zod'
import { type Center, PLACES_KEY, saveZone, type Zone } from '@laffa/api'
import { priceText, zoneSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { FormSheet } from '../../dashboard/form-sheet'
import { NameFields } from '../../dashboard/name-fields'
import { nextPosition } from '../../dashboard/position'
import { useChange } from '../../dashboard/use-change'

type ZoneValues = z.input<typeof zoneSchema>
type ZoneOutput = z.output<typeof zoneSchema>

/** Adds an area to a center, or changes one. */
export function ZoneSheet({ center, zone, onClose }: { center: Center; zone?: Zone; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { register, handleSubmit, formState } = useForm<ZoneValues, unknown, ZoneOutput>({
    resolver: zodResolver(zoneSchema),
    defaultValues: {
      nameAr: zone?.nameAr ?? '',
      nameEn: zone?.nameEn ?? '',
      fee: zone ? priceText(zone.feeCents) : '',
      minutes: zone?.minutes ? String(zone.minutes) : '',
    },
  })
  const { errors } = formState
  const change = useChange(
    PLACES_KEY,
    (values: ZoneOutput) =>
      saveZone(client, { ...values, id: zone?.id, centerId: center.id, position: zone?.position ?? nextPosition(center.zones) }),
    { quiet: true },
  )
  const submit = handleSubmit((values) =>
    change.mutate(values, {
      onSuccess() {
        toast.success(t('common.saved'))
        onClose()
      },
    }),
  )
  return (
    <FormSheet
      title={t(zone ? 'admin.places.editZone' : 'admin.places.newZone')}
      submitLabel={t(zone ? 'common.save' : 'admin.places.addZone')}
      pending={change.isPending}
      error={change.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <NameFields nameAr={register('nameAr')} nameEn={register('nameEn')} errors={errors} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('admin.places.fee')} error={fieldError(errors.fee)}>
          <UnitInput unit={t('common.currency')} {...register('fee')} />
        </Field>
        <Field label={t('admin.places.minutes')} error={fieldError(errors.minutes)}>
          <UnitInput unit={t('admin.places.minuteUnit')} inputMode="numeric" {...register('minutes')} />
        </Field>
      </div>
      <p className="text-hint text-muted-foreground">{t('admin.places.minutesHint')}</p>
    </FormSheet>
  )
}
