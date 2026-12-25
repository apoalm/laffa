import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import type { FieldError, UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

type NameFieldsProps = {
  nameAr: UseFormRegisterReturn
  nameEn: UseFormRegisterReturn
  errors: { nameAr?: FieldError; nameEn?: FieldError }
}

/** The name in both languages, side by side. */
export function NameFields({ nameAr, nameEn, errors }: NameFieldsProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t('admin.places.nameAr')} error={fieldError(errors.nameAr)}>
        <Input autoComplete="off" {...nameAr} />
      </Field>
      <Field label={t('admin.places.nameEn')} error={fieldError(errors.nameEn)}>
        <Input autoComplete="off" {...nameEn} />
      </Field>
    </div>
  )
}
