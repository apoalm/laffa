import { zodResolver } from '@hookform/resolvers/zod'
import { DRIVING_KEY, reportUnpaidReturn } from '@laffa/api'
import { AppError, unpaidReturnSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSheet } from '../../dashboard/form-sheet'
import { useChange } from '../../dashboard/use-change'

/** Tells Laffa that a store has its items back and did not repay the driver. */
export function ReportSheet({ orderId, onClose }: { orderId: string; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(unpaidReturnSchema), defaultValues: { description: '' } })
  const send = useChange(DRIVING_KEY, (description: string) => reportUnpaidReturn(client, { orderId, description }), {
    quiet: true,
    onDone: () => toast.success(t('driver.orders.reportSent')),
  })
  const submit = handleSubmit(({ description }) =>
    send.mutate(description, {
      onSuccess: onClose,
      onError(error) {
        // The page shows by now that it was sent before, or that the store paid.
        if (!(error instanceof AppError) || (error.code !== 'complaint_exists' && error.code !== 'order_changed')) return
        toast.error(t(`errors.${error.code}`))
        onClose()
      },
    }),
  )
  return (
    <FormSheet
      title={t('driver.orders.reportTitle')}
      submitLabel={t('driver.orders.reportSend')}
      pending={send.isPending}
      error={send.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <p className="text-small text-muted-foreground">{t('driver.orders.reportBody')}</p>
      <Field label={t('driver.orders.reportWhat')} error={fieldError(formState.errors.description)}>
        <Textarea dir="auto" {...register('description')} readOnly={send.isPending} />
      </Field>
    </FormSheet>
  )
}
