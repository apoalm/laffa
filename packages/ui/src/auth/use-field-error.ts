import { isAppErrorCode } from '@laffa/shared'
import type { FieldError } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

/** Translates the error of a form field. The schemas give error codes as messages. */
export function useFieldError() {
  const { t } = useTranslation('shared')
  return (error: FieldError | undefined) =>
    error && t(`errors.${isAppErrorCode(error.message) ? error.message : 'unknown'}`)
}
