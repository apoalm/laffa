import { zodResolver } from '@hookform/resolvers/zod'
import { prepTimeSchema } from '@laffa/shared'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { type PrepTime, PrepTimeChoice } from './prep-time'

type AnswerSheetProps<T> = { pending: boolean; onAnswer(answer: T): void; onClose(): void }

/** Asks how long the order takes. Render it only while it is open. */
export function AcceptSheet({ pending, onAnswer, onClose }: AnswerSheetProps<number>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [choice, setChoice] = useState<PrepTime>('20')
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(prepTimeSchema), defaultValues: { minutes: '' } })
  const submit = handleSubmit(({ minutes }) => onAnswer(minutes))
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      title={t('merchant.orders.prepTitle')}
      hint={t('merchant.orders.prepHint')}
      confirmLabel={t('merchant.orders.acceptConfirm')}
      cancelLabel={t('common.back')}
      pending={pending}
      onConfirm={() => (choice === 'other' ? void submit() : onAnswer(Number(choice)))}
    >
      <PrepTimeChoice value={choice} onChange={setChoice} error={fieldError(formState.errors.minutes)} input={register('minutes')} />
    </ConfirmSheet>
  )
}
