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

type ReasonSheetProps = {
  title: string
  hint?: string
  confirmLabel: string
  /** Whole sentences, as they will be read. Another one can always be written. */
  reasons: readonly string[]
  /** The one that is chosen at first. */
  first?: string
  pending: boolean
  onAnswer(reason: string): void
  onClose(): void
}

const OTHER = 'other'

/** Asks why an order is turned down, for somebody who will read it. Render it only while it is open. */
export function ReasonSheet({ title, hint, confirmLabel, reasons, first = reasons[0], pending, onAnswer, onClose }: ReasonSheetProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [choice, setChoice] = useState(first ?? OTHER)
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(rejectionSchema), defaultValues: { reason: '' } })
  const submit = handleSubmit(({ reason }) => onAnswer(reason))
  return (
    <ConfirmSheet
      open
      onOpenChange={onClose}
      title={title}
      hint={hint}
      confirmLabel={confirmLabel}
      cancelLabel={t('common.back')}
      danger
      pending={pending}
      onConfirm={() => (choice === OTHER ? void submit() : onAnswer(choice))}
    >
      <ChoiceList<string>
        label={title}
        value={choice}
        onChange={setChoice}
        options={[...reasons.map((reason) => ({ value: reason, label: reason })), { value: OTHER, label: t('merchant.orders.reasons.other') }]}
      />
      {choice === OTHER && (
        <Field label={t('merchant.orders.reasonLabel')} error={fieldError(formState.errors.reason)}>
          <Textarea {...register('reason')} />
        </Field>
      )}
    </ConfirmSheet>
  )
}
