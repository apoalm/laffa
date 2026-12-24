import { signedMediaQuery } from '@laffa/api'
import { UploadField } from '@laffa/ui/components/upload-field'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { canRetry, type PhotoUpload } from './use-photo-upload'

type PhotoFieldProps = {
  label: string
  hint: string
  icon: LucideIcon
  upload: PhotoUpload
  /** Where the photo is stored, if it was uploaded. */
  path: string | undefined
  error?: string
}

/** One private photo of the application. */
export function PhotoField({ label, hint, icon, upload, path, error }: PhotoFieldProps) {
  const { t } = useTranslation()
  const client = useSupabase()
  // A photo from before this page was opened. Without its link the row still says that it is there.
  const stored = useQuery({ ...signedMediaQuery(client, path ?? ''), enabled: Boolean(path) && !upload.previewUrl })
  return (
    <UploadField
      label={label}
      hint={hint}
      icon={icon}
      error={error}
      state={{
        status: upload.status,
        previewUrl: upload.previewUrl ?? stored.data,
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
