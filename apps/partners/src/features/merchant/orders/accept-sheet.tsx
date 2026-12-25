import { zodResolver } from '@hookform/resolvers/zod'
import { prepTimeSchema } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

const TIMES = ['10', '15', '20', '30', '45', '60'] as const
type Choice = (typeof TIMES)[number] | 'other'

type AnswerSheetProps<T> = { pending: boolean; onAnswer(answer: T): void; onClose(): void }

/** Asks how long the order takes. Render it only while it is open. */
export function AcceptSheet({ pending, onAnswer, onClose }: AnswerSheetProps<number>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [choice, setChoice] = useState<Choice>('20')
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
      <ChoiceRow<Choice>
        look="chips"
        label={t('merchant.orders.prepTitle')}
        value={choice}
        onChange={setChoice}
        options={[
          ...TIMES.map((value) => ({
            value,
            label: value === '60' ? t('merchant.orders.hour') : t('merchant.orders.minutes', { count: Number(value) }),
          })),
          { value: 'other', label: t('merchant.orders.otherTime') },
        ]}
        className="flex-wrap"
      />
      {choice === 'other' && (
        <Field label={t('merchant.orders.otherTimeLabel')} error={fieldError(formState.errors.minutes)}>
          <UnitInput unit={t('merchant.orders.minutesUnit')} inputMode="numeric" {...register('minutes')} />
        </Field>
      )}
    </ConfirmSheet>
  )
}
