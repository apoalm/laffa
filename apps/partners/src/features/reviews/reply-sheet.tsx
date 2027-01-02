import { zodResolver } from '@hookform/resolvers/zod'
import { type OwnReview, replyToReview, REVIEWS_KEY } from '@laffa/api'
import { AppError, replySchema } from '@laffa/shared'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSheet } from '../dashboard/form-sheet'
import { useChange } from '../dashboard/use-change'

/** The one answer to a review, for everybody who reads it. */
export function ReplySheet({ review, onClose }: { review: OwnReview; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(replySchema), defaultValues: { reply: '' } })
  const send = useChange(REVIEWS_KEY, (reply: string) => replyToReview(client, review.id, reply), {
    quiet: true,
    onDone: () => toast.success(t('reviews.sent')),
  })
  const submit = handleSubmit(({ reply }) =>
    send.mutate(reply, {
      onSuccess: onClose,
      onError(error) {
        // The list shows by now what another device sent.
        if (!(error instanceof AppError) || (error.code !== 'reply_exists' && error.code !== 'review_not_found')) return
        toast.error(t(`errors.${error.code}`))
        onClose()
      },
    }),
  )
  return (
    <FormSheet
      title={t('reviews.replyTitle', { name: `\u2068${review.name}\u2069` })}
      submitLabel={t('reviews.send')}
      pending={send.isPending}
      error={send.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <p className="text-small text-muted-foreground">{t('reviews.replyHint')}</p>
      <Field label={t('reviews.yourReply')} hideLabel error={fieldError(formState.errors.reply)}>
        <Textarea dir="auto" {...register('reply')} readOnly={send.isPending} />
      </Field>
    </FormSheet>
  )
}
