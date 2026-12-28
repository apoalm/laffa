import { signedMediaQuery } from '@laffa/api'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import type { ComponentProps } from 'react'

import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'

type PhotoFieldProps = Omit<ComponentProps<typeof UploadPhotoField>, 'storedUrl'> & {
  /** Where the photo is stored, if it was uploaded. */
  path: string | undefined
}

/** One private photo of the application. */
export function PhotoField({ path, ...props }: PhotoFieldProps) {
  const client = useSupabase()
  const stored = useQuery({ ...signedMediaQuery(client, path ?? ''), enabled: Boolean(path) && !props.upload.previewUrl })
  return <UploadPhotoField {...props} storedUrl={stored.data} />
}
