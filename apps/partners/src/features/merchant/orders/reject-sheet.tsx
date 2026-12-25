import { zodResolver } from '@hookform/resolvers/zod'
import { rejectionSchema } from '@laffa/shared'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

const REASONS = ['soldOut', 'busy', 'closing', 'other'] as const
type Reason = (typeof REASONS)[number]

/** Asks for the reason, which the customer will read. Render it only while it is open. */
export function RejectSheet({ pending, onAnswer, onClose }: { pending: boolean; onAnswer(reason: string): void; onClose(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [choice, setChoice] = useState<Reason>('soldOut')
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(rejectionSchema), defaultValues: { reason: '' } })
  const submit = handleSubmit(({ reason }) => onAnswer(reason))
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      title={t('merchant.orders.rejectTitle')}
      hint={t('merchant.orders.rejectHint')}
      confirmLabel={t('merchant.orders.rejectConfirm')}
      cancelLabel={t('common.back')}
      danger
      pending={pending}
      onConfirm={() => (choice === 'other' ? void submit() : onAnswer(t(`merchant.orders.reasons.${choice}`)))}
    >
      <ChoiceList<Reason>
        label={t('merchant.orders.rejectTitle')}
        value={choice}
        onChange={setChoice}
        options={REASONS.map((reason) => ({ value: reason, label: t(`merchant.orders.reasons.${reason}`) }))}
      />
      {choice === 'other' && (
        <Field label={t('merchant.orders.reasonLabel')} error={fieldError(formState.errors.reason)}>
          <Textarea {...register('reason')} />
        </Field>
      )}
    </ConfirmSheet>
  )
}
