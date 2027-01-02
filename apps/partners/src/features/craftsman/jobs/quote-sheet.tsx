import { zodResolver } from '@hookform/resolvers/zod'
import { type CraftJob, craftJobQuery, CRAFTING_KEY, quoteService } from '@laffa/api'
import { AppError, formatPrice, serviceQuoteSchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSheet } from '../../dashboard/form-sheet'
import { useChange } from '../../dashboard/use-change'
import { useCraftShift } from '../shift/shift'

/** These say that the request, or its price, is not what it was when the form opened. */
const MOVED_ON = ['request_changed', 'request_not_found', 'service_quote_changed']

/** What the whole job costs, and what that pays for. The customer agrees to both together. */
export function QuoteSheet({ job, onClose }: { job: CraftJob; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { userId } = useCraftShift()
  // The price that they change is the one they saw when they began, also if another device writes one in the meantime.
  const [seenAt] = useState(job.quote?.at ?? null)
  const { register, handleSubmit, formState, control } = useForm({
    resolver: zodResolver(serviceQuoteSchema),
    defaultValues: { price: job.quote ? String(job.quote.cents / 100) : '', work: job.quote?.work ?? '' },
  })
  const typed = serviceQuoteSchema.shape.price.safeParse(useWatch({ control, name: 'price' }))
  const finish = () => {
    toast.success(t('craftsman.job.sent'))
    onClose()
  }
  // The customer may have answered in the meantime. The form is gone by then, and the craftsman has to hear that the price did not arrive.
  const send = useChange(CRAFTING_KEY, (quote: { cents: number; work: string }) => quoteService(client, { id: job.id, seenAt, ...quote }), {
    quiet: true,
    onDone: finish,
    onFail(error, { cents, work }) {
      // Only the answer may have got lost. The request was read again, and may know.
      const now = queryClient.getQueryData(craftJobQuery(client, job.id, userId).queryKey)?.quote
      if (now && now.at !== seenAt && now.cents === cents && now.work === work) return finish()
      if (!(error instanceof AppError) || !MOVED_ON.includes(error.code)) return
      toast.error(t(`errors.${error.code}`))
      onClose()
    },
  })
  const submit = handleSubmit(({ price: cents, work }) => send.mutate({ cents, work }))
  return (
    <FormSheet
      title={t('craftsman.job.writeTitle')}
      submitLabel={t('craftsman.job.send', { price: typed.success ? formatPrice(typed.data, locale) : '' }).trim()}
      pending={send.isPending}
      error={send.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <Field label={t('craftsman.job.writePrice')} error={fieldError(formState.errors.price)}>
        <UnitInput unit={t('common.currency')} {...register('price')} readOnly={send.isPending} />
      </Field>
      <Field label={t('craftsman.job.writeWork')} hint={t('craftsman.job.writeWorkHint')} error={fieldError(formState.errors.work)}>
        <Textarea dir="auto" {...register('work')} readOnly={send.isPending} />
      </Field>
    </FormSheet>
  )
}
