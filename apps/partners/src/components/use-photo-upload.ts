import { uploadMedia } from '@laffa/api'
import { AppError, type AppErrorCode, type MediaKind } from '@laffa/shared'
import { shrinkImage } from '@laffa/web-core/lib/shrink-image'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useEffect, useRef, useState } from 'react'

export type PhotoUpload = {
  status: 'empty' | 'running' | 'done' | 'failed'
  /** The photo that was chosen on this page. A photo from before has none. */
  previewUrl?: string
  error?: AppErrorCode
  pick(file: File): void
  retry(): void
  remove(): void
}

type Options = {
  /** The same photo is stored once for each kind. */
  kinds: readonly MediaKind[]
  /** True if the form already has the paths. */
  hasPaths: boolean
  /** Called with one path for each kind, or with null when the photo is gone. */
  onChange(paths: string[] | null): void
}

/** The photo itself is fine after these, so it can be sent again. */
const CAN_RETRY: readonly AppErrorCode[] = ['network', 'unknown', 'too_many_uploads']
export const canRetry = (upload: PhotoUpload) => upload.error !== undefined && CAN_RETRY.includes(upload.error)

/** Shrinks a photo and uploads it as soon as it is chosen, so that sending the form later takes no time. */
export function usePhotoUpload({ kinds, hasPaths, onChange }: Options): PhotoUpload {
  const client = useSupabase()
  const [current, setCurrent] = useState<Pick<PhotoUpload, 'status' | 'previewUrl' | 'error'>>({ status: hasPaths ? 'done' : 'empty' })
  const running = useRef<AbortController>(undefined)
  const chosen = useRef<{ file: File; previewUrl: string }>(undefined)

  function forget() {
    running.current?.abort()
    running.current = undefined
    if (chosen.current) URL.revokeObjectURL(chosen.current.previewUrl)
    chosen.current = undefined
  }
  // A page that is left stops its uploads.
  useEffect(() => forget, [])

  async function upload() {
    const photo = chosen.current
    if (!photo) return
    const controller = new AbortController()
    running.current = controller
    const show = (next: Pick<PhotoUpload, 'status' | 'error'>) => {
      if (running.current === controller) setCurrent({ ...next, previewUrl: photo.previewUrl })
    }
    show({ status: 'running' })
    try {
      const file = await shrinkImage(photo.file)
      const paths: string[] = []
      for (const kind of kinds) paths.push(await uploadMedia(client, { kind, file, signal: controller.signal }))
      if (running.current !== controller) return
      onChange(paths)
      show({ status: 'done' })
    } catch (error) {
      show({ status: 'failed', error: error instanceof AppError ? error.code : 'unknown' })
    }
  }

  return {
    ...current,
    pick(file) {
      forget()
      chosen.current = { file, previewUrl: URL.createObjectURL(file) }
      void upload()
    },
    retry: () => void upload(),
    remove() {
      forget()
      onChange(null)
      setCurrent({ status: 'empty' })
    },
  }
}
