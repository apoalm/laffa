import { AppError } from '@laffa/shared'
import { Notice } from '@laffa/ui/components/notice'
import { useTranslation } from 'react-i18next'

/** Why something was not done, right where it was asked for. */
export function Problem({ error, text }: { error: unknown; text?: string }) {
  const { t } = useTranslation()
  return (
    <div role="alert">
      <Notice tone="error">{text ?? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`)}</Notice>
    </div>
  )
}
