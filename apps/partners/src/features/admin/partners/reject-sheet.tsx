import { zodResolver } from '@hookform/resolvers/zod'
import { type PartnerRole, rejectionSchema } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

const ID_REASONS = ['idUnclear', 'idExpired', 'selfieUnclear'] as const
const STORE_REASONS = ['addressUnclear', 'phoneUnreachable'] as const
type Reason = (typeof ID_REASONS | typeof STORE_REASONS)[number]

type RejectSheetProps = {
  role: PartnerRole
  open: boolean
  onOpenChange(open: boolean): void
  pending: boolean
  error?: string
  onReject(reason: string): void
}

/** Asks for the reason, which the partner will read. */
export function RejectSheet({ role, open, onOpenChange, pending, error, onReject }: RejectSheetProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const form = useForm({ resolver: zodResolver(rejectionSchema), defaultValues: { reason: '' } })
  const reason = useWatch({ control: form.control, name: 'reason' })

  const reasons: readonly Reason[] = role === 'merchant' ? STORE_REASONS : ID_REASONS
  const textOf = (name: Reason) => t(`admin.partners.reasons.${name}`)
  return (
    <ConfirmSheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('admin.partners.rejectTitle')}
      hint={t('admin.partners.rejectHint')}
      confirmLabel={t('admin.partners.rejectConfirm')}
      cancelLabel={t('common.back')}
      danger
      pending={pending}
      error={error}
      onConfirm={form.handleSubmit((values) => onReject(values.reason))}
    >
      <ChoiceRow<Reason | ''>
        look="chips"
        label={t('admin.partners.rejectTitle')}
        // Nothing is chosen once the text was changed.
        value={reasons.find((name) => textOf(name) === reason) ?? ''}
        onChange={(name) => name && form.setValue('reason', textOf(name), { shouldValidate: true })}
        // Each reason is a problem, then what to do about it. The problem is enough to choose by.
        options={reasons.map((name) => ({ value: name, label: textOf(name).split('.')[0]! }))}
        className="flex-wrap"
      />
      <Field label={t('admin.partners.rejectReason')} error={fieldError(form.formState.errors.reason)}>
        <Textarea {...form.register('reason')} />
      </Field>
    </ConfirmSheet>
  )
}
