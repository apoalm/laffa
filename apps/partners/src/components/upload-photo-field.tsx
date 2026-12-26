import { UploadField } from '@laffa/ui/components/upload-field'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { canRetry, type PhotoUpload } from '@laffa/web-core/lib/use-photo-upload'

type UploadPhotoFieldProps = {
  label: string
  hint: string
  icon: LucideIcon
  upload: PhotoUpload
  /** The link of a photo from before this page was opened. Without it, the row still says that it is there. */
  storedUrl?: string
  error?: string
}

/** The field of an upload that usePhotoUpload runs. */
export function UploadPhotoField({ label, hint, icon, upload, storedUrl, error }: UploadPhotoFieldProps) {
  const { t } = useTranslation()
  return (
    <UploadField
      label={label}
      hint={hint}
      icon={icon}
      error={error}
      state={{
        status: upload.status,
        previewUrl: upload.previewUrl ?? storedUrl,
        error: upload.error && upload.error !== 'network' ? t(`errors.${upload.error}`) : undefined,
        canRetry: canRetry(upload),
      }}
      onPick={upload.pick}
      onRetry={upload.retry}
      onRemove={upload.remove}
      texts={{
        running: t('upload.running'),
        done: t('upload.done'),
        failed: t('upload.failed'),
        cancel: t('upload.cancel', { name: label }),
        remove: t('upload.remove', { name: label }),
      }}
    />
  )
}
