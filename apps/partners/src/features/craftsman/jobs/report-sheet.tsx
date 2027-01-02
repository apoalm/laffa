import { zodResolver } from '@hookform/resolvers/zod'
import { CRAFTING_KEY, reportCustomer } from '@laffa/api'
import { AppError, CRAFT_REPORT_KINDS, craftReportSchema, type CraftReportValues } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { FieldError } from '@laffa/ui/components/field-error'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useId } from 'react'
import { useController, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSheet } from '../../dashboard/form-sheet'
import { useChange } from '../../dashboard/use-change'

/** These say that it was sent before, or that the time for it is over. The page shows which. */
const MOVED_ON = ['complaint_exists', 'request_changed', 'request_not_found', 'complaint_closed']

/** Tells Laffa what went wrong with a customer, who does not read it. */
export function ReportSheet({ id, onClose }: { id: string; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const errorId = useId()
  const client = useSupabase()
  const { register, handleSubmit, formState, control, clearErrors } = useForm({
    resolver: zodResolver(craftReportSchema),
    defaultValues: { kind: null as unknown as CraftReportValues['kind'], description: '' },
  })
  const { field, fieldState } = useController({ control, name: 'kind' })
  const kindError = fieldError(fieldState.error)
  const send = useChange(CRAFTING_KEY, (report: CraftReportValues) => reportCustomer(client, { id, ...report }), {
    quiet: true,
    onDone: () => toast.success(t('craftsman.report.sent')),
  })
  const submit = handleSubmit((report) =>
    send.mutate(report, {
      onSuccess: onClose,
      onError(error) {
        if (!(error instanceof AppError) || !MOVED_ON.includes(error.code)) return
        toast.error(t(`errors.${error.code}`))
        onClose()
      },
    }),
  )
  return (
    <FormSheet
      title={t('craftsman.report.ask')}
      submitLabel={t('craftsman.report.send')}
      pending={send.isPending}
      error={send.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-2">
        <span aria-hidden className="text-small font-semibold">
          {t('craftsman.report.kind')}
        </span>
        <ChoiceRow
          look="chips"
          label={t('craftsman.report.kind')}
          value={field.value}
          onChange={(kind) => {
            field.onChange(kind)
            clearErrors('kind')
          }}
          options={CRAFT_REPORT_KINDS.map((value) => ({ value, label: t(`craftsman.report.${value}`) }))}
          disabled={send.isPending}
          className="flex-wrap"
        />
        {kindError && <FieldError id={errorId}>{kindError}</FieldError>}
      </div>
      <Field label={t('driver.orders.reportWhat')} hideLabel error={fieldError(formState.errors.description)}>
        <Textarea dir="auto" {...register('description')} readOnly={send.isPending} />
      </Field>
    </FormSheet>
  )
}
