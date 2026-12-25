import { zodResolver } from '@hookform/resolvers/zod'
import { type Center, PLACES_KEY, saveCenterLimits } from '@laffa/api'
import { centerLimitsSchema, priceText } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { useChange } from '../../dashboard/use-change'

type Limits = z.output<typeof centerLimitsSchema>

export function LimitsTab({ center }: { center: Center }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { register, handleSubmit, formState } = useForm<z.input<typeof centerLimitsSchema>, unknown, Limits>({
    resolver: zodResolver(centerLimitsSchema),
    defaultValues: {
      maxOrder: priceText(center.maxOrderCents),
      maxOpenOrders: String(center.maxOpenOrders),
      maxNowJobs: String(center.maxNowJobs),
    },
  })
  const { errors } = formState
  const change = useChange(PLACES_KEY, (limits: Limits) => saveCenterLimits(client, center.id, limits))
  const submit = handleSubmit((limits) => change.mutate(limits, { onSuccess: () => toast.success(t('common.saved')) }))
  const count = { dir: 'ltr', inputMode: 'numeric', autoComplete: 'off', className: 'rtl:text-end' } as const
  return (
    <form method="post" noValidate className="flex flex-col gap-4 pt-4" onSubmit={(event) => void submit(event)}>
      <Field label={t('admin.places.maxOrder')} hint={t('admin.places.maxOrderHint')} error={fieldError(errors.maxOrder)}>
        <UnitInput unit={t('common.currency')} {...register('maxOrder')} />
      </Field>
      <Field label={t('admin.places.maxOpenOrders')} error={fieldError(errors.maxOpenOrders)}>
        <Input {...count} {...register('maxOpenOrders')} />
      </Field>
      <Field label={t('admin.places.maxNowJobs')} error={fieldError(errors.maxNowJobs)}>
        <Input {...count} {...register('maxNowJobs')} />
      </Field>
      <Button type="submit" block loading={change.isPending}>
        {t('common.save')}
      </Button>
    </form>
  )
}
