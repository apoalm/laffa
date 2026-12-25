import { AppError } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { FieldError } from '@laffa/ui/components/field-error'
import { Sheet } from '@laffa/ui/components/sheet'
import type { ReactNode, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'

type FormSheetProps = {
  title: string
  submitLabel: string
  pending: boolean
  error: Error | null
  onSubmit(event: SubmitEvent<HTMLFormElement>): void
  onClose(): void
  children: ReactNode
}

/** A few fields in a sheet. Render it only while it is open, so that it starts from what is stored. */
export function FormSheet({ title, submitLabel, pending, error, onSubmit, onClose, children }: FormSheetProps) {
  const { t } = useTranslation()
  const close = () => {
    if (!pending) onClose()
  }
  return (
    <Sheet open onOpenChange={close} title={title}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!pending) onSubmit(event)
        }}
      >
        {children}
        {error && <FieldError id="form-error">{t(`errors.${error instanceof AppError ? error.code : 'unknown'}`)}</FieldError>}
        <div className="flex flex-col gap-2">
          <Button type="submit" block loading={pending}>
            {submitLabel}
          </Button>
          <Button type="button" variant="ghost" block onClick={close}>
            {t('common.back')}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
